import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Send,
  Loader2,
  Sparkles,
  Check,
  Plus,
  Trash2,
  Lock,
  Unlock,
  Calendar,
  MapPin,
  Copy,
  MessageCircle,
  UserPlus,
  Clock,
  CheckCircle2,
  Circle,
  Trophy,
  Users,
  Wand2,
  ExternalLink,
  ShieldCheck,
  Image as ImageIcon,
  Film,
  FileText,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, formatRelativeTime, handleFirestoreError, isSafeUrl, OperationType } from '../../lib/firebase';
import { callNexoraChatGpt } from '../../lib/api';
import { useNexora } from '../../context/NexoraContext';
import { Avatar, VerifiedBadge } from '../Avatar';
import { AskChatGptView } from '../AskChatGptView';
import { ReelsView } from '../ReelsView';
import { MusicLibrary } from '../MusicLibraryModal';
import { CommunitiesView, CreatorStudioView, EventsView, ExploreView } from '../SecondaryHubViews';
import { PostCard } from '../PostCard';
import { UniverseComingSoon } from './UniverseComingSoon';
import {
  LiveScoreCenterScreen,
  ScorePredictionArenaScreen,
  LeagueExplorerScreen,
  SportsNewsRadarScreen,
  SportsAiLabScreen,
  GlobalSportsCalendarScreen,
} from './SportsUniverseScreens';
import {
  UniversalLanguageBridgeScreen,
  AIMessageTwinScreen,
  VoiceToTextScreen,
  ConversationAiToolsScreen,
  AudioVideoCallHubScreen,
  FriendshipGalaxyScreen,
  FriendAnniversariesScreen,
  DreamToReelScreen,
  TrustShieldAiScreen,
  WorldIntelligenceRadarScreen,
} from './Future2040Screens';
import type { UniverseFeature } from '../../data/universeCatalog';
import type { ConversationDoc, EventDoc, PostDoc, StoryDoc } from '../../types';

// Lazy-loaded feature bundles for ultra-fast initial navigation
const ParallelChatWorldScreen = lazy(() =>
  import('./ActivatedUniverseScreens').then((m) => ({ default: m.ParallelChatWorldScreen }))
);
const SharedMediaRoomsScreen = lazy(() =>
  import('./ActivatedUniverseScreens').then((m) => ({ default: m.SharedMediaRoomsScreen }))
);
const FriendVerseRoomsScreen = lazy(() =>
  import('./ActivatedUniverseScreens').then((m) => ({ default: m.FriendVerseRoomsScreen }))
);
const WatchTogetherScreen = lazy(() =>
  import('./ActivatedUniverseScreens').then((m) => ({ default: m.WatchTogetherScreen }))
);
const EmotionRoomsScreen = lazy(() =>
  import('./ActivatedUniverseScreens').then((m) => ({ default: m.EmotionRoomsScreen }))
);
const NexoraMetaCityScreen = lazy(() =>
  import('./ActivatedUniverseScreens').then((m) => ({ default: m.NexoraMetaCityScreen }))
);
const VirtualSportsArenaScreen = lazy(() =>
  import('./ActivatedUniverseScreens').then((m) => ({ default: m.VirtualSportsArenaScreen }))
);
const MultiplayerQuizBattleScreen = lazy(() =>
  import('./ActivatedUniverseScreens').then((m) => ({ default: m.MultiplayerQuizBattleScreen }))
);
const HoloChat3DScreen = lazy(() =>
  import('./ActivatedUniverseScreens').then((m) => ({ default: m.HoloChat3DScreen }))
);
const RealityReelsScreen = lazy(() =>
  import('./ActivatedUniverseScreens').then((m) => ({ default: m.RealityReelsScreen }))
);
const AiVideoEditorScreen = lazy(() =>
  import('./ActivatedUniverseScreens').then((m) => ({ default: m.AiVideoEditorScreen }))
);

const NexoraWorldMapScreen = lazy(() =>
  import('./NextGenExpansionScreens').then((m) => ({ default: m.NexoraWorldMapScreen }))
);
const AiPersonalAssistantScreen = lazy(() =>
  import('./NextGenExpansionScreens').then((m) => ({ default: m.AiPersonalAssistantScreen }))
);
const ParallelLifeScreen = lazy(() =>
  import('./NextGenExpansionScreens').then((m) => ({ default: m.ParallelLifeScreen }))
);
const DualCreatorStudioScreen = lazy(() =>
  import('./NextGenExpansionScreens').then((m) => ({ default: m.DualCreatorStudioScreen }))
);
const TimeCapsule2040Screen = lazy(() =>
  import('./NextGenExpansionScreens').then((m) => ({ default: m.TimeCapsule2040Screen }))
);
const FootballIntelligenceScreen = lazy(() =>
  import('./NextGenExpansionScreens').then((m) => ({ default: m.FootballIntelligenceScreen }))
);
const FutureAcademyProScreen = lazy(() =>
  import('./NextGenExpansionScreens').then((m) => ({ default: m.FutureAcademyProScreen }))
);
const MemoryGalaxyScreen = lazy(() =>
  import('./NextGenExpansionScreens').then((m) => ({ default: m.MemoryGalaxyScreen }))
);
const CreatorStudio40Suite = lazy(() =>
  import('./CreatorStudio40').then((m) => ({ default: m.CreatorStudio40Suite }))
);
const FriendshipGoalsWidget = lazy(() =>
  import('./Nexora40Suites').then((m) => ({ default: m.FriendshipGoalsWidget }))
);
const MyDigitalWorldPanel = lazy(() =>
  import('./Nexora40Suites').then((m) => ({ default: m.MyDigitalWorldPanel }))
);
const AiContentRecommendationsCard = lazy(() =>
  import('./Nexora40Suites').then((m) => ({ default: m.AiContentRecommendationsCard }))
);
const AiLanguagePracticePanel = lazy(() =>
  import('./Nexora40Suites').then((m) => ({ default: m.AiLanguagePracticePanel }))
);
const MultiplayerMiniGamesPanel = lazy(() =>
  import('./Nexora40Suites').then((m) => ({ default: m.MultiplayerMiniGamesPanel }))
);
const MusicDiscoveryChallengePanel = lazy(() =>
  import('./Nexora40Suites').then((m) => ({ default: m.MusicDiscoveryChallengePanel }))
);
const DigitalTalentShowPanel = lazy(() =>
  import('./Nexora40Suites').then((m) => ({ default: m.DigitalTalentShowPanel }))
);

function ScreenLoader() {
  return (
    <div className="py-16 flex items-center justify-center gap-2 text-xs text-zinc-500">
      <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
      <span>Loading feature...</span>
    </div>
  );
}

export interface UniverseScreenRouterProps {
  feature: UniverseFeature;
  isTracked: boolean;
  onToggleTrack: (featureId: string) => void;
  onBack: () => void;
  onOpenFeature: (featureId: string) => void;
  onOpenProfile: (uid: string) => void;
  onStartChat: (uid: string) => void;
  onOpenConversation: (convId: string) => void;
  onSharePostToMessage: (post: PostDoc) => void;
  onOpenSettings: () => void;
}

function getMs(ts: unknown): number {
  return (ts as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
}

/* ===================== SHARED LOCAL HOOKS ===================== */
function useOwnPosts(myUid: string) {
  const [posts, setPosts] = useState<PostDoc[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'posts'), where('authorUid', '==', myUid), limit(80)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) }))
          .sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt));
        setPosts(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'posts');
      }
    );
    return unsub;
  }, [myUid]);
  return { posts, loading };
}

function useSharedPosts(myUid: string) {
  const [posts, setPosts] = useState<PostDoc[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(
        collection(db, 'posts'),
        where('isDraft', '==', false),
        where('privacy', 'in', ['public', 'friends']),
        limit(100)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) }))
          .sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt));
        setPosts(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'posts');
      }
    );
    return unsub;
  }, [myUid]);
  return { posts, loading };
}

/* ===================== 1. AI TWIN ===================== */
function AITwinScreen() {
  const { user, myProfile, notes } = useNexora();
  const [tone, setTone] = useState<'friendly' | 'concise' | 'creative' | 'thoughtful'>('friendly');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'model'; text: string }>>([]);

  const myRecentNotes = notes
    .filter((n) => n.authorUid === user?.uid)
    .slice(0, 3)
    .map((n) => n.text);

  const handleSend = async () => {
    const q = input.trim();
    if (!q || busy) return;
    const nextHist = [...messages, { role: 'user' as const, text: q }];
    setMessages(nextHist);
    setInput('');
    setBusy(true);
    try {
      const personaPrompt = [
        `Act as the personal AI Twin of ${myProfile?.displayName || 'this NEXORA user'} (@${myProfile?.username || 'member'}).`,
        myProfile?.bio ? `Bio: "${myProfile.bio}".` : '',
        myProfile?.location ? `Location: ${myProfile.location}.` : '',
        myRecentNotes.length > 0 ? `Recent notes style: ${myRecentNotes.join(' | ')}.` : '',
        `Respond in a ${tone} tone. Keep it authentic, concise, and helpful.`,
        `User request: ${q}`,
      ]
        .filter(Boolean)
        .join('\n');
      const res = await callNexoraChatGpt({ mode: 'chat', prompt: personaPrompt, history: messages.slice(-6) });
      setMessages([...nextHist, { role: 'model', text: res.text }]);
    } catch (err) {
      setMessages([
        ...nextHist,
        { role: 'model', text: err instanceof Error ? err.message : 'Unable to reach AI Twin right now.' },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Avatar src={myProfile?.photoURL} name={myProfile?.displayName} size="lg" ring />
          <div>
            <h2 className="font-display font-bold text-lg">{myProfile?.displayName || 'Your'}&apos;s AI Twin</h2>
            <p className="text-xs text-zinc-500">
              Grounded in your real profile bio &amp; notes · Tone: <span className="capitalize font-medium text-purple-600 dark:text-purple-400">{tone}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
          {(['friendly', 'concise', 'creative', 'thoughtful'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTone(t)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                tone === t
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 min-h-[340px] flex flex-col">
        <div className="flex-1 space-y-3 overflow-y-auto max-h-[50vh] pr-1">
          {messages.length === 0 ? (
            <div className="py-10 text-center space-y-4">
              <p className="text-sm text-zinc-500 max-w-md mx-auto">
                Draft replies to friends, polish your bio, or brainstorm post ideas in your own personal tone.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {[
                  'Draft a warm reply to a friend checking in on me',
                  'Rewrite my NEXORA bio in 1 punchy line',
                  'Suggest 3 weekend post ideas for my vibe',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setInput(prompt)}
                    className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-purple-500/10 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, idx) => (
              <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'nexora-gradient text-white'
                      : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))
          )}
          {busy && (
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin text-purple-500" /> Thinking in your voice...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask your AI Twin to draft a message or idea..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="min-h-[42px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-4 h-4" /> Send
          </button>
        </form>
      </div>
    </div>
  );
}

/* ===================== 2. DREAM BUILDER ===================== */
interface SavedDream {
  id: string;
  title: string;
  timeframe: string;
  plan: string;
  steps: Array<{ text: string; done: boolean }>;
  createdAt: number;
}

function DreamBuilderScreen() {
  const { user, showToast } = useNexora();
  const storageKey = `nexora_dreams_${user?.uid || 'guest'}`;
  const [dreams, setDreams] = useState<SavedDream[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || '[]');
    } catch {
      return [];
    }
  });
  const [goal, setGoal] = useState('');
  const [timeframe, setTimeframe] = useState('30 days');
  const [busy, setBusy] = useState(false);

  const persist = (next: SavedDream[]) => {
    setDreams(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };

  const handleBuild = async () => {
    if (!goal.trim() || busy) return;
    setBusy(true);
    try {
      const res = await callNexoraChatGpt({
        mode: 'write',
        prompt: `Create a practical, motivating 5-step roadmap to achieve this goal in ${timeframe}: "${goal.trim()}". Output each step on its own numbered line (1. to 5.), clear and actionable, no extra fluff.`,
      });
      const lines = res.text
        .split('\n')
        .map((l) => l.replace(/^\s*[-*\d.)]+\s*/, '').trim())
        .filter((l) => l.length > 4)
        .slice(0, 6);
      const item: SavedDream = {
        id: `${Date.now()}`,
        title: goal.trim(),
        timeframe,
        plan: res.text,
        steps: (lines.length ? lines : [res.text]).map((text) => ({ text, done: false })),
        createdAt: Date.now(),
      };
      persist([item, ...dreams]);
      setGoal('');
      showToast('Dream roadmap generated and saved!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate roadmap.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleStep = (dreamId: string, idx: number) => {
    persist(
      dreams.map((d) =>
        d.id === dreamId
          ? { ...d, steps: d.steps.map((s, i) => (i === idx ? { ...s, done: !s.done } : s)) }
          : d
      )
    );
  };

  const removeDream = (dreamId: string) => {
    persist(dreams.filter((d) => d.id !== dreamId));
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display font-bold text-lg">Build a Goal Roadmap</h2>
          <p className="text-xs text-zinc-500">Describe a dream or personal project and turn it into an actionable checklist.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="e.g. Launch my photography portfolio or run a 10K"
            className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="7 days">7 days</option>
            <option value="30 days">30 days</option>
            <option value="90 days">90 days</option>
            <option value="6 months">6 months</option>
            <option value="1 year">1 year</option>
          </select>
          <button
            type="button"
            onClick={handleBuild}
            disabled={busy || !goal.trim()}
            className="min-h-[44px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Generate Plan
          </button>
        </div>
      </div>

      {dreams.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">No saved roadmaps yet. Enter a goal above to build your first plan.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {dreams.map((d) => {
            const doneCount = d.steps.filter((s) => s.done).length;
            const pct = d.steps.length ? Math.round((doneCount / d.steps.length) * 100) : 0;
            return (
              <div key={d.id} className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-base">{d.title}</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Target: {d.timeframe} · {doneCount}/{d.steps.length} complete ({pct}%)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeDream(d.id)}
                    aria-label="Delete roadmap"
                    className="p-2 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <div className="h-full nexora-gradient transition-all duration-300" style={{ width: `${pct}%` }} />
                </div>
                <div className="space-y-2">
                  {d.steps.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => toggleStep(d.id, i)}
                      className="w-full flex items-start gap-2.5 text-left p-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
                    >
                      {s.done ? (
                        <CheckCircle2 className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                      )}
                      <span className={`text-sm leading-snug ${s.done ? 'line-through text-zinc-400' : 'text-zinc-800 dark:text-zinc-200'}`}>
                        {s.text}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ===================== 3. AI CREATOR STUDIO ===================== */
function AICreatorStudioScreen({
  onOpenProfile,
  onStartChat,
}: {
  onOpenProfile: (uid: string) => void;
  onStartChat: (uid: string) => void;
}) {
  const { showToast } = useNexora();
  const [mode, setMode] = useState<'caption' | 'hashtags' | 'alt_text' | 'subtitles'>('caption');
  const [seed, setSeed] = useState('');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);

  const handleGenerate = async () => {
    if (!seed.trim() || busy) return;
    setBusy(true);
    try {
      const res = await callNexoraChatGpt({ mode, prompt: seed.trim() });
      setOutput(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Generation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="max-w-4xl mx-auto rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg">AI Content Toolkit</h2>
            <p className="text-xs text-zinc-500">Generate captions, hashtags, alt text, and reel subtitles with OpenAI ChatGPT.</p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
            {(
              [
                ['caption', 'Captions'],
                ['hashtags', 'Hashtags'],
                ['alt_text', 'Alt Text'],
                ['subtitles', 'Subtitles'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  mode === m
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            placeholder="Describe your photo, video, or reel topic..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <button
            type="button"
            onClick={handleGenerate}
            disabled={busy || !seed.trim()}
            className="min-h-[44px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            Generate
          </button>
        </div>
        {output && (
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-500 capitalize">Generated {mode.replace('_', ' ')}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(output);
                  showToast('Copied to clipboard!', 'success');
                }}
                className="text-xs font-semibold text-purple-600 dark:text-purple-400 flex items-center gap-1 hover:underline"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
            </div>
            <p className="text-sm whitespace-pre-wrap text-zinc-800 dark:text-zinc-200 leading-relaxed">{output}</p>
          </div>
        )}
      </div>

      <CreatorStudio40Suite onOpenProfile={onOpenProfile} onStartChat={onStartChat} />
      <CreatorStudioView />
    </div>
  );
}

/* ===================== 4. FRIENDSHIP DNA ===================== */
function FriendshipDNAScreen({
  onOpenProfile,
  onStartChat,
}: {
  onOpenProfile: (uid: string) => void;
  onStartChat: (uid: string) => void;
}) {
  const { user, profilesMap, getFriendUids, getMutualFriendUids, friendships, onlineUids } = useNexora();
  const myUid = user?.uid || '';
  const myFriendIds = getFriendUids(myUid);

  const rows = useMemo(() => {
    return myFriendIds
      .map((fid) => {
        const profile = profilesMap[fid];
        const mutuals = getMutualFriendUids(fid);
        const theirFriends = getFriendUids(fid);
        const fDoc = friendships.find((f) => f.members.includes(myUid) && f.members.includes(fid));
        const sharedLocation =
          profile?.location &&
          profilesMap[myUid]?.location &&
          profile.location.toLowerCase().trim() === profilesMap[myUid].location!.toLowerCase().trim();
        return {
          uid: fid,
          profile,
          mutualCount: mutuals.length,
          theirFriendsCount: theirFriends.length,
          sharedLocation: Boolean(sharedLocation),
          since: fDoc?.createdAt,
        };
      })
      .filter((r) => Boolean(r.profile))
      .sort((a, b) => b.mutualCount - a.mutualCount);
  }, [myFriendIds, profilesMap, getMutualFriendUids, getFriendUids, friendships, myUid]);

  const totalMutualEdges = rows.reduce((acc, r) => acc + r.mutualCount, 0);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4">
          <p className="text-xs text-zinc-500">Mutual Friends</p>
          <p className="mt-1 font-display font-extrabold text-2xl tabular-nums">{myFriendIds.length}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4">
          <p className="text-xs text-zinc-500">Active Now</p>
          <p className="mt-1 font-display font-extrabold text-2xl tabular-nums text-pink-500">
            {myFriendIds.filter((id) => onlineUids.has(id)).length}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4">
          <p className="text-xs text-zinc-500">Shared Links</p>
          <p className="mt-1 font-display font-extrabold text-2xl tabular-nums text-purple-600 dark:text-purple-400">
            {totalMutualEdges}
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">
            Add mutual friends on NEXORA to explore real shared connections and Friendship DNA overlap.
          </p>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
          {rows.map((r) => (
            <div key={r.uid} className="p-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onOpenProfile(r.uid)}
                className="flex items-center gap-3 min-w-0 text-left flex-1"
              >
                <Avatar
                  src={r.profile.photoURL}
                  name={r.profile.displayName}
                  size="md"
                  showStatus
                  isOnline={onlineUids.has(r.uid)}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate flex items-center gap-1">
                    {r.profile.displayName}
                    {r.profile.isVerified && <VerifiedBadge />}
                  </p>
                  <p className="text-xs text-zinc-500 truncate">
                    {r.mutualCount} mutual {r.mutualCount === 1 ? 'friend' : 'friends'}
                    {r.sharedLocation ? ` · Same city (${r.profile.location})` : ''}
                    {r.since ? ` · Connected ${formatRelativeTime(r.since)}` : ''}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onStartChat(r.uid)}
                className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-purple-500/15 text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Message
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== 5. INTEREST BRIDGE ===================== */
function InterestBridgeScreen({ onOpenProfile }: { onOpenProfile: (uid: string) => void }) {
  const { user, myProfile, profilesList, getFriendshipStatus, sendFriendRequest, cancelFriendRequest, onlineUids } =
    useNexora();
  const [topic, setTopic] = useState('');
  const myUid = user?.uid || '';

  const myKeywords = useMemo(() => {
    const raw = `${myProfile?.bio || ''} ${myProfile?.location || ''}`.toLowerCase();
    return raw.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  }, [myProfile]);

  const matches = useMemo(() => {
    const term = topic.trim().toLowerCase();
    return profilesList
      .filter((p) => p.uid !== myUid && getFriendshipStatus(p.uid) !== 'BLOCKED')
      .map((p) => {
        const hay = `${p.displayName} ${p.username} ${p.bio || ''} ${p.location || ''}`.toLowerCase();
        const shared = myKeywords.filter((k) => hay.includes(k));
        return { profile: p, shared, matchesQuery: !term || hay.includes(term) };
      })
      .filter((m) => m.matchesQuery)
      .sort((a, b) => b.shared.length - a.shared.length);
  }, [profilesList, myUid, getFriendshipStatus, myKeywords, topic]);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <h2 className="font-display font-bold text-lg">Discover by Shared Interests</h2>
        <p className="text-xs text-zinc-500">
          Matches real NEXORA members based on bio keywords, location, and topics you search.
        </p>
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Filter by interest, city, role, or name..."
          className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
      </div>

      {matches.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">No members matched that topic yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {matches.slice(0, 24).map(({ profile, shared }) => {
            const st = getFriendshipStatus(profile.uid);
            return (
              <div
                key={profile.uid}
                className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(profile.uid)}
                  className="flex items-start gap-3 text-left"
                >
                  <Avatar
                    src={profile.photoURL}
                    name={profile.displayName}
                    size="md"
                    showStatus
                    isOnline={onlineUids.has(profile.uid)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{profile.displayName}</p>
                    <p className="text-xs text-zinc-500 truncate">
                      @{profile.username}
                      {profile.location ? ` · ${profile.location}` : ''}
                    </p>
                    {profile.bio && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 line-clamp-2">{profile.bio}</p>
                    )}
                    {shared.length > 0 && (
                      <p className="text-[11px] text-purple-600 dark:text-purple-400 font-medium mt-1">
                        Shared topics: {shared.slice(0, 3).join(', ')}
                      </p>
                    )}
                  </div>
                </button>
                <div className="flex justify-end">
                  {st === 'FRIENDS' ? (
                    <span className="text-xs font-semibold text-zinc-500 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5 text-purple-500" /> Friends
                    </span>
                  ) : st === 'REQUEST_SENT' ? (
                    <button
                      type="button"
                      onClick={() => cancelFriendRequest(profile.uid)}
                      className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-600 dark:text-zinc-300"
                    >
                      Cancel Request
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => sendFriendRequest(profile.uid)}
                      className="px-3.5 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Add Friend
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ===================== 6. TRUSTED CIRCLE ===================== */
function TrustedCircleScreen({
  onStartChat,
  onOpenProfile,
}: {
  onStartChat: (uid: string) => void;
  onOpenProfile: (uid: string) => void;
}) {
  const { user, profilesMap, getFriendUids, onlineUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const storageKey = `nexora_trusted_circle_${myUid}`;
  const [circleIds, setCircleIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || '[]');
    } catch {
      return [];
    }
  });

  const friends = getFriendUids(myUid)
    .map((id) => profilesMap[id])
    .filter(Boolean);

  const toggleMember = (uid: string) => {
    const exists = circleIds.includes(uid);
    const next = exists ? circleIds.filter((id) => id !== uid) : [...circleIds, uid];
    setCircleIds(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
    showToast(exists ? 'Removed from Trusted Circle.' : 'Added to Trusted Circle.', 'info');
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg">Your Trusted Circle</h2>
          <p className="text-xs text-zinc-500">
            Select your closest mutual friends for quick messaging and personal check-ins.
          </p>
        </div>
        <span className="font-mono text-sm font-bold text-purple-600 dark:text-purple-400 tabular-nums">
          {circleIds.filter((id) => friends.some((f) => f.uid === id)).length} selected
        </span>
      </div>

      {friends.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">Add mutual friends first to build your Trusted Circle.</p>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
          {friends.map((fp) => {
            const inCircle = circleIds.includes(fp.uid);
            return (
              <div key={fp.uid} className="p-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpenProfile(fp.uid)}
                  className="flex items-center gap-3 min-w-0 text-left flex-1"
                >
                  <Avatar src={fp.photoURL} name={fp.displayName} size="md" showStatus isOnline={onlineUids.has(fp.uid)} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{fp.displayName}</p>
                    <p className="text-xs text-zinc-500 truncate">@{fp.username}</p>
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  {inCircle && (
                    <button
                      type="button"
                      onClick={() => onStartChat(fp.uid)}
                      aria-label={`Message ${fp.displayName}`}
                      className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-purple-500/15"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleMember(fp.uid)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      inCircle
                        ? 'nexora-gradient text-white'
                        : 'border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {inCircle ? 'In Circle' : 'Add'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ===================== 7. SHARED MEMORIES ===================== */
function SharedMemoriesScreen({
  onOpenProfile,
  onSharePostToMessage,
}: {
  onOpenProfile: (uid: string) => void;
  onSharePostToMessage: (post: PostDoc) => void;
}) {
  const { user, getFriendUids } = useNexora();
  const myUid = user?.uid || '';
  const { posts, loading } = useSharedPosts(myUid);
  const friendSet = useMemo(() => new Set([myUid, ...getFriendUids(myUid)]), [myUid, getFriendUids]);
  const [mediaFilter, setMediaFilter] = useState<'all' | 'photo' | 'video'>('all');

  const memories = posts.filter((p) => {
    if (!friendSet.has(p.authorUid)) return false;
    if (p.mediaUrls.length === 0) return false;
    if (mediaFilter === 'photo') return p.kind === 'photo';
    if (mediaFilter === 'video') return p.kind === 'video' || p.kind === 'reel';
    return true;
  });

  return (
    <div className="max-w-2xl mx-auto w-full space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg">Shared Memories</h2>
          <p className="text-xs text-zinc-500">Photo &amp; video moments from you and your mutual friends.</p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#131622]">
          {(['all', 'photo', 'video'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setMediaFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                mediaFilter === f
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
        </div>
      ) : memories.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">No shared photo or video memories yet. Share a post to start your timeline.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {memories.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onOpenProfile={onOpenProfile}
              onShareToMessage={onSharePostToMessage}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== 8. SOCIAL TIME MACHINE ===================== */
function SocialTimeMachineScreen() {
  const { user, notes } = useNexora();
  const myUid = user?.uid || '';
  const { posts, loading } = useOwnPosts(myUid);
  const myNotes = notes.filter((n) => n.authorUid === myUid);

  const grouped = useMemo(() => {
    const entries: Array<{ id: string; type: 'Post' | 'Draft' | 'Note'; text: string; ms: number; media?: string }> = [
      ...posts.map((p) => ({
        id: `p_${p.id}`,
        type: (p.isDraft ? 'Draft' : 'Post') as 'Post' | 'Draft',
        text: p.caption || `(${p.kind} post)`,
        ms: getMs(p.createdAt) || Date.now(),
        media: p.mediaUrls?.[0],
      })),
      ...myNotes.map((n) => ({
        id: `n_${n.id}`,
        type: 'Note' as const,
        text: n.text,
        ms: getMs(n.createdAt) || Date.now(),
      })),
    ].sort((a, b) => b.ms - a.ms);

    const map = new Map<string, typeof entries>();
    for (const e of entries) {
      const label = new Date(e.ms).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      const arr = map.get(label) || [];
      arr.push(e);
      map.set(label, arr);
    }
    return Array.from(map.entries());
  }, [posts, myNotes]);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-6">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5">
        <h2 className="font-display font-bold text-lg">Your Chronological Archive</h2>
        <p className="text-xs text-zinc-500">
          {posts.length} posts &amp; drafts · {myNotes.length} active notes organized by month.
        </p>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
        </div>
      ) : grouped.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">Your timeline archive is empty. Publish a post or share a note to record history.</p>
        </div>
      ) : (
        grouped.map(([month, items]) => (
          <section key={month} className="space-y-3">
            <h3 className="text-xs font-display font-bold text-zinc-500 uppercase tracking-wider px-1">
              {month} · {items.length}
            </h3>
            <div className="space-y-2.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 flex items-start gap-3.5"
                >
                  {item.media && isSafeUrl(item.media) && (
                    <img
                      src={item.media}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-xl object-cover shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-zinc-500">
                      <span className="font-semibold text-purple-600 dark:text-purple-400">{item.type}</span>
                      {' · '}
                      {new Date(item.ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                    <p className="text-sm text-zinc-800 dark:text-zinc-200 mt-1 whitespace-pre-wrap break-words">
                      {item.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

/* ===================== 9. TIME CAPSULE ===================== */
interface CapsuleItem {
  id: string;
  title: string;
  message: string;
  unlockAt: string;
  createdAt: number;
}

function TimeCapsuleScreen() {
  const { user, showToast } = useNexora();
  const storageKey = `nexora_capsules_${user?.uid || 'guest'}`;
  const [capsules, setCapsules] = useState<CapsuleItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || '[]');
    } catch {
      return [];
    }
  });
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [unlockAt, setUnlockAt] = useState(() => {
    const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });

  const persist = (next: CapsuleItem[]) => {
    setCapsules(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };

  const handleSeal = () => {
    if (!title.trim() || !message.trim() || !unlockAt) return;
    const item: CapsuleItem = {
      id: `${Date.now()}`,
      title: title.trim(),
      message: message.trim(),
      unlockAt,
      createdAt: Date.now(),
    };
    persist([item, ...capsules]);
    setTitle('');
    setMessage('');
    showToast(`Time Capsule sealed until ${unlockAt}!`, 'success');
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3.5">
        <div>
          <h2 className="font-display font-bold text-lg">Seal a Time Capsule</h2>
          <p className="text-xs text-zinc-500">Write a personal note locked until a future date you choose.</p>
        </div>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Capsule title (e.g. Letter to next year)"
          className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Write your memory, prediction, or promise..."
          className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <Calendar className="w-4 h-4 text-purple-500" />
            Unlock date:
            <input
              type="date"
              value={unlockAt}
              onChange={(e) => setUnlockAt(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-white text-xs font-mono"
            />
          </label>
          <button
            type="button"
            onClick={handleSeal}
            disabled={!title.trim() || !message.trim()}
            className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Lock className="w-4 h-4" /> Seal Capsule
          </button>
        </div>
      </div>

      {capsules.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">No sealed capsules yet. Create your first one above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {capsules.map((c) => {
            const unlockMs = new Date(`${c.unlockAt}T00:00:00`).getTime();
            const isUnlocked = Date.now() >= unlockMs;
            return (
              <div
                key={c.id}
                className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isUnlocked ? (
                      <Unlock className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <Lock className="w-4 h-4 text-purple-500 shrink-0" />
                    )}
                    <h3 className="font-display font-bold text-sm">{c.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => persist(capsules.filter((x) => x.id !== c.id))}
                    aria-label="Delete capsule"
                    className="text-zinc-400 hover:text-red-500 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500 font-mono">
                  {isUnlocked ? `Unlocked on ${c.unlockAt}` : `Locked until ${c.unlockAt}`}
                </p>
                {isUnlocked ? (
                  <p className="text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap pt-1">{c.message}</p>
                ) : (
                  <p className="text-xs italic text-zinc-400 pt-1">
                    Contents remain hidden until the unlock date arrives.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ===================== 10. SOCIAL PASSPORT ===================== */
function SocialPassportScreen() {
  const { user, myProfile, getFriendUids, notes, bookmarks, showToast } = useNexora();
  const myUid = user?.uid || '';
  const { posts } = useOwnPosts(myUid);
  const friendCount = getFriendUids(myUid).length;
  const publishedPosts = posts.filter((p) => !p.isDraft).length;
  const passportUrl = `${window.location.origin}/#/profile/${myProfile?.username || myUid}`;
  const joinYear = myProfile?.createdAt
    ? new Date(getMs(myProfile.createdAt) || Date.now()).getFullYear()
    : new Date().getFullYear();

  return (
    <div className="max-w-xl mx-auto w-full space-y-5">
      <div className="rounded-3xl p-[1.5px] nexora-gradient shadow-2xl shadow-purple-600/20">
        <div className="rounded-[22.5px] bg-[#0F121D] text-white p-6 sm:p-7 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono tracking-widest text-pink-400 uppercase">NEXORA Citizen Passport</p>
              <p className="text-xs text-zinc-400 mt-0.5">Member since {joinYear}</p>
            </div>
            <span className="font-mono text-xs text-zinc-400">ID · {myUid.slice(0, 8).toUpperCase()}</span>
          </div>

          <div className="flex items-center gap-4">
            <Avatar src={myProfile?.photoURL} name={myProfile?.displayName} size="lg" ring />
            <div className="min-w-0 flex-1">
              <h2 className="font-display font-extrabold text-xl truncate flex items-center gap-1.5">
                {myProfile?.displayName || user?.displayName}
                {myProfile?.isVerified && <VerifiedBadge />}
              </h2>
              <p className="text-xs text-zinc-400 truncate">@{myProfile?.username || 'member'}</p>
              {myProfile?.location && (
                <p className="text-xs text-zinc-300 mt-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-orange-400" /> {myProfile.location}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-4 border-t border-white/10 text-center">
            <div>
              <p className="font-mono font-bold text-lg tabular-nums">{friendCount}</p>
              <p className="text-[10px] text-zinc-400">Friends</p>
            </div>
            <div>
              <p className="font-mono font-bold text-lg tabular-nums">{publishedPosts}</p>
              <p className="text-[10px] text-zinc-400">Posts</p>
            </div>
            <div>
              <p className="font-mono font-bold text-lg tabular-nums">
                {notes.filter((n) => n.authorUid === myUid).length}
              </p>
              <p className="text-[10px] text-zinc-400">Notes</p>
            </div>
            <div>
              <p className="font-mono font-bold text-lg tabular-nums">{bookmarks.length}</p>
              <p className="text-[10px] text-zinc-400">Saved</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-white/10">
            <div className="bg-white p-2.5 rounded-2xl shrink-0">
              <QRCodeSVG value={passportUrl} size={96} />
            </div>
            <div className="space-y-2 text-center sm:text-left flex-1">
              <p className="text-xs text-zinc-300 leading-relaxed">
                Share your NEXORA Passport with real friends to connect quickly via QR or handle.
              </p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`@${myProfile?.username || myUid} · ${passportUrl}`);
                  showToast('Passport handle copied!', 'success');
                }}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Passport Link
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ===================== 11. DIGITAL IDENTITY ===================== */
function DigitalIdentityScreen({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { user, myProfile, showToast } = useNexora();
  const [theme, setTheme] = useState<'purple' | 'orange' | 'pink' | 'slate' | 'aurora' | 'midnight'>(myProfile?.theme || 'purple');
  const [isPrivate, setIsPrivate] = useState(Boolean(myProfile?.isPrivate));
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!user?.uid) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'profiles', user.uid), {
        theme,
        isPrivate,
        updatedAt: serverTimestamp(),
      });
      showToast('Digital identity updated!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${user.uid}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 space-y-5">
        <div className="flex items-center gap-4">
          <Avatar src={myProfile?.photoURL} name={myProfile?.displayName} size="lg" ring />
          <div>
            <h2 className="font-display font-bold text-lg">{myProfile?.displayName}</h2>
            <p className="text-xs text-zinc-500">
              @{myProfile?.username} · {myProfile?.isVerified ? 'Verified Member' : 'Standard Member'}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Profile Accent Theme</p>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                ['purple', 'from-purple-600 to-fuchsia-500', 'Purple'],
                ['pink', 'from-pink-600 to-rose-500', 'Pink'],
                ['orange', 'from-orange-500 to-amber-500', 'Orange'],
                ['slate', 'from-slate-700 to-zinc-800', 'Slate'],
              ] as const
            ).map(([id, grad, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTheme(id)}
                className={`p-3 rounded-xl border text-center transition-all ${
                  theme === id
                    ? 'border-purple-500 ring-2 ring-purple-500/30'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <span className={`block w-full h-5 rounded-lg bg-gradient-to-r ${grad} mb-1.5`} />
                <span className="text-xs font-semibold">{label}</span>
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 cursor-pointer">
          <div>
            <p className="text-sm font-semibold">Private Profile Mode</p>
            <p className="text-xs text-zinc-500">Limit visibility of friend-only profile details.</p>
          </div>
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="w-4 h-4 accent-purple-600"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onOpenSettings}
            className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
          >
            Open Full Account Settings <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Identity'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ===================== 12. WORLD STORY ===================== */
function WorldStoryScreen({
  onOpenProfile,
  onSharePostToMessage,
}: {
  onOpenProfile: (uid: string) => void;
  onSharePostToMessage: (post: PostDoc) => void;
}) {
  const { profilesMap } = useNexora();
  const [stories, setStories] = useState<StoryDoc[]>([]);
  const [posts, setPosts] = useState<PostDoc[]>([]);
  const [selectedLoc, setSelectedLoc] = useState<string>('all');

  useEffect(() => {
    const u1 = onSnapshot(
      query(collection(db, 'stories'), where('privacy', 'in', ['public', 'friends', 'close_friends']), limit(50)),
      (snap) => {
        const now = Date.now();
        setStories(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StoryDoc, 'id'>) }))
            .filter((s) => s.privacy === 'public' && (s.expiresAtMs > now || s.isHighlight))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'stories')
    );
    const u2 = onSnapshot(
      query(collection(db, 'posts'), where('isDraft', '==', false), where('privacy', '==', 'public'), limit(60)),
      (snap) => {
        setPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
    );
    return () => {
      u1();
      u2();
    };
  }, []);

  const locations = useMemo(() => {
    const set = new Set<string>();
    for (const p of posts) if (p.location?.trim()) set.add(p.location.trim());
    for (const s of stories) if (s.location?.trim()) set.add(s.location.trim());
    return Array.from(set).slice(0, 12);
  }, [posts, stories]);

  const filteredPosts = posts.filter((p) => selectedLoc === 'all' || p.location?.trim() === selectedLoc);

  return (
    <div className="max-w-2xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <h2 className="font-display font-bold text-lg">Global Public Stories &amp; Places</h2>
        <p className="text-xs text-zinc-500">
          {stories.length} active public stories · {locations.length} tagged places worldwide.
        </p>
        {locations.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedLoc('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 ${
                selectedLoc === 'all'
                  ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950'
                  : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500'
              }`}
            >
              Everywhere
            </button>
            {locations.map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setSelectedLoc(loc)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 flex items-center gap-1 ${
                  selectedLoc === loc
                    ? 'bg-purple-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <MapPin className="w-3 h-3" /> {loc}
              </button>
            ))}
          </div>
        )}
      </div>

      {stories.length > 0 && (
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
          {stories.map((s) => {
            const author = profilesMap[s.authorUid];
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onOpenProfile(s.authorUid)}
                className="w-36 h-48 shrink-0 rounded-2xl overflow-hidden relative p-3 flex flex-col justify-between text-left text-white shadow-md"
                style={{ background: s.bgStyle || 'linear-gradient(135deg,#7C3AED,#EC4899)' }}
              >
                {s.mediaUrl && isSafeUrl(s.mediaUrl) && (
                  <img
                    src={s.mediaUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                <div className="relative z-10 flex items-center gap-1.5">
                  <Avatar src={author?.photoURL} name={author?.displayName} size="xs" />
                  <span className="text-[11px] font-semibold truncate drop-shadow">{author?.displayName || 'Member'}</span>
                </div>
                <p className="relative z-10 text-xs font-medium line-clamp-3 drop-shadow">{s.text || s.location || ''}</p>
              </button>
            );
          })}
        </div>
      )}

      {filteredPosts.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">No public posts found for this location yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((p) => (
            <PostCard key={p.id} post={p} onOpenProfile={onOpenProfile} onShareToMessage={onSharePostToMessage} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== 13. CREATOR PORTFOLIO ===================== */
function CreatorPortfolioScreen() {
  const { user, myProfile, showToast } = useNexora();
  const { posts, loading } = useOwnPosts(user?.uid || '');
  const publicWork = posts.filter((p) => !p.isDraft && p.privacy === 'public');
  const totalLikes = publicWork.reduce((a, p) => a + (p.likesCount || 0), 0);
  const totalComments = publicWork.reduce((a, p) => a + (p.commentsCount || 0), 0);
  const totalSaves = publicWork.reduce((a, p) => a + (p.savesCount || 0), 0);

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar src={myProfile?.photoURL} name={myProfile?.displayName} size="lg" ring />
          <div>
            <h2 className="font-display font-extrabold text-xl">{myProfile?.displayName}</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {publicWork.length} public works · {totalLikes} likes · {totalComments} comments · {totalSaves} saves
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(
              `${myProfile?.displayName} (@${myProfile?.username}) on NEXORA — ${publicWork.length} public posts, ${totalLikes} likes.`
            );
            showToast('Portfolio summary copied!', 'success');
          }}
          className="px-4 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Copy className="w-3.5 h-3.5" /> Copy Summary
        </button>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
        </div>
      ) : publicWork.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">Publish public photo, video, or text posts to populate your Creator Portfolio.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
          {publicWork.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col"
            >
              <div className="aspect-square bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center overflow-hidden">
                {p.mediaUrls[0] && isSafeUrl(p.mediaUrls[0]) && p.kind === 'photo' ? (
                  <img src={p.mediaUrls[0]} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : p.kind === 'video' || p.kind === 'reel' ? (
                  <Film className="w-8 h-8 text-purple-500" />
                ) : p.mediaUrls[0] ? (
                  <ImageIcon className="w-8 h-8 text-pink-500" />
                ) : (
                  <div className="p-4 text-xs text-zinc-600 dark:text-zinc-300 line-clamp-5">{p.caption}</div>
                )}
              </div>
              <div className="p-3">
                <p className="text-xs font-medium truncate">{p.caption || `${p.kind} post`}</p>
                <p className="text-[11px] text-zinc-500 font-mono mt-0.5">
                  {p.likesCount} likes · {p.commentsCount} replies
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== 14. SMART POST SCHEDULER ===================== */
function SmartPostSchedulerScreen() {
  const { user, showToast } = useNexora();
  const myUid = user?.uid || '';
  const { posts, loading } = useOwnPosts(myUid);
  const scheduleKey = `nexora_post_schedule_${myUid}`;
  const [scheduleMap, setScheduleMap] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(scheduleKey) || '{}');
    } catch {
      return {};
    }
  });
  const [caption, setCaption] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'friends' | 'private'>('public');
  const [targetDate, setTargetDate] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [saving, setSaving] = useState(false);

  const drafts = posts.filter((p) => p.isDraft);

  const handleQueueDraft = async () => {
    if (!myUid || !caption.trim() || saving) return;
    setSaving(true);
    try {
      const hashtags = Array.from(new Set(caption.match(/#[a-zA-Z0-9_]+/g) || [])).slice(0, 15);
      const ref = await addDoc(collection(db, 'posts'), {
        authorUid: myUid,
        kind: 'text',
        caption: caption.trim().slice(0, 2200),
        mediaUrls: [],
        hashtags,
        privacy,
        isDraft: true,
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        savesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const next = { ...scheduleMap, [ref.id]: targetDate };
      setScheduleMap(next);
      localStorage.setItem(scheduleKey, JSON.stringify(next));
      setCaption('');
      showToast('Draft queued in Firestore!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posts');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishNow = async (postId: string) => {
    try {
      await updateDoc(doc(db, 'posts', postId), { isDraft: false, updatedAt: serverTimestamp() });
      showToast('Post published to your feed!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
    }
  };

  const handleDeleteDraft = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'posts', postId));
      showToast('Draft deleted.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3.5">
        <div>
          <h2 className="font-display font-bold text-lg">Queue a Draft Post</h2>
          <p className="text-xs text-zinc-500">
            Saves as a real Firestore draft with your planned target time. Publish with one click whenever you are ready.
          </p>
        </div>
        <textarea
          rows={3}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Write your upcoming post caption and #hashtags..."
          className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="datetime-local"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-mono"
            />
            <select
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value as 'public' | 'friends' | 'private')}
              className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
            >
              <option value="public">Public</option>
              <option value="friends">Friends</option>
              <option value="private">Private</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleQueueDraft}
            disabled={saving || !caption.trim()}
            className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" /> {saving ? 'Saving...' : 'Save to Queue'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-10 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
        </div>
      ) : drafts.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">No queued drafts yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {drafts.map((d) => (
            <div
              key={d.id}
              className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm text-zinc-900 dark:text-white whitespace-pre-wrap break-words">{d.caption}</p>
                <p className="text-[11px] text-zinc-500 mt-1 flex items-center gap-1.5">
                  <FileText className="w-3 h-3" />
                  <span className="capitalize">{d.privacy}</span>
                  {scheduleMap[d.id] && (
                    <>
                      <span>·</span>
                      <span className="font-mono">Planned {scheduleMap[d.id].replace('T', ' ')}</span>
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handlePublishNow(d.id)}
                  className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold"
                >
                  Publish Now
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteDraft(d.id)}
                  aria-label="Delete draft"
                  className="p-2 rounded-xl text-zinc-400 hover:text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== 15. SOCIAL MISSIONS & 17. ACHIEVEMENT CENTER ===================== */
function SocialMissionsScreen() {
  const { user, myProfile, getFriendUids, notes, bookmarks } = useNexora();
  const myUid = user?.uid || '';
  const { posts } = useOwnPosts(myUid);
  const friendCount = getFriendUids(myUid).length;
  const published = posts.filter((p) => !p.isDraft).length;
  const myNotesCount = notes.filter((n) => n.authorUid === myUid).length;
  const profileComplete = Boolean(myProfile?.bio?.trim() && myProfile?.location?.trim());

  const missions = [
    { label: 'Complete your bio & location', done: profileComplete, progress: profileComplete ? 'Done' : 'Incomplete' },
    { label: 'Connect with your first mutual friend', done: friendCount >= 1, progress: `${Math.min(friendCount, 1)}/1` },
    { label: 'Build a circle of 5 friends', done: friendCount >= 5, progress: `${Math.min(friendCount, 5)}/5` },
    { label: 'Publish your first post', done: published >= 1, progress: `${Math.min(published, 1)}/1` },
    { label: 'Share 5 posts with NEXORA', done: published >= 5, progress: `${Math.min(published, 5)}/5` },
    { label: 'Post an active Share Note', done: myNotesCount >= 1, progress: `${Math.min(myNotesCount, 1)}/1` },
    { label: 'Bookmark a favorite post', done: bookmarks.length >= 1, progress: `${Math.min(bookmarks.length, 1)}/1` },
  ];

  const completed = missions.filter((m) => m.done).length;

  return (
    <div className="max-w-2xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-lg">Live Activity Missions</h2>
            <p className="text-xs text-zinc-500">Tracked automatically from your real NEXORA account.</p>
          </div>
          <span className="font-mono font-bold text-sm text-purple-600 dark:text-purple-400 tabular-nums">
            {completed}/{missions.length}
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
          <div
            className="h-full nexora-gradient transition-all duration-300"
            style={{ width: `${Math.round((completed / missions.length) * 100)}%` }}
          />
        </div>
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
        {missions.map((m) => (
          <div key={m.label} className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {m.done ? (
                <CheckCircle2 className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0" />
              ) : (
                <Circle className="w-5 h-5 text-zinc-300 dark:text-zinc-600 shrink-0" />
              )}
              <span className={`text-sm font-medium ${m.done ? 'text-zinc-950 dark:text-white' : 'text-zinc-600 dark:text-zinc-400'}`}>
                {m.label}
              </span>
            </div>
            <span className="font-mono text-xs text-zinc-500 tabular-nums">{m.progress}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AchievementCenterScreen() {
  const { user, myProfile, getFriendUids, notes, bookmarks } = useNexora();
  const myUid = user?.uid || '';
  const { posts } = useOwnPosts(myUid);
  const friendCount = getFriendUids(myUid).length;
  const published = posts.filter((p) => !p.isDraft);
  const totalLikes = published.reduce((a, p) => a + (p.likesCount || 0), 0);

  const badges = [
    { name: 'Early Explorer', desc: 'Joined NEXORA and created a profile.', earned: Boolean(myProfile) },
    { name: 'Verified Identity', desc: 'Verified member badge active on profile.', earned: Boolean(myProfile?.isVerified) },
    { name: 'First Connection', desc: 'Accepted at least 1 mutual friend.', earned: friendCount >= 1 },
    { name: 'Social Connector', desc: 'Reached 5 mutual friends.', earned: friendCount >= 5 },
    { name: 'First Storyteller', desc: 'Published your first post.', earned: published.length >= 1 },
    { name: 'Note Sharer', desc: 'Posted an active Share Note.', earned: notes.some((n) => n.authorUid === myUid) },
    { name: 'Curator', desc: 'Saved posts to your bookmarks.', earned: bookmarks.length >= 1 },
    { name: 'Community Spark', desc: 'Received 10+ total likes on posts.', earned: totalLikes >= 10 },
  ];

  const earnedCount = badges.filter((b) => b.earned).length;

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex items-center justify-between">
        <div>
          <h2 className="font-display font-bold text-lg">Achievement Center</h2>
          <p className="text-xs text-zinc-500">Milestones unlocked from verified account activity.</p>
        </div>
        <span className="font-mono font-bold text-sm text-amber-500 tabular-nums">
          {earnedCount}/{badges.length} unlocked
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {badges.map((b) => (
          <div
            key={b.name}
            className={`rounded-2xl p-4 border flex items-start gap-3.5 ${
              b.earned
                ? 'bg-white dark:bg-[#131622] border-amber-400/50'
                : 'bg-zinc-50 dark:bg-[#0F121D] border-zinc-200 dark:border-zinc-800 opacity-60'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                b.earned
                  ? 'bg-gradient-to-br from-amber-400 via-orange-500 to-pink-500 text-white'
                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
              }`}
            >
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-display font-bold">{b.name}</p>
              <p className="text-xs text-zinc-500 mt-0.5">{b.desc}</p>
              <p className={`text-[11px] font-semibold mt-1.5 ${b.earned ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-400'}`}>
                {b.earned ? 'Unlocked' : 'Locked'}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ===================== 16. EVENT COUNTDOWN ===================== */
function EventCountdownScreen() {
  const [events, setEvents] = useState<EventDoc[]>([]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const unsub = onSnapshot(
      query(collection(db, 'events'), where('privacy', 'in', ['public', 'friends']), limit(50)),
      (snap) => {
        setEvents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventDoc, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'events')
    );
    return () => {
      clearInterval(timer);
      unsub();
    };
  }, []);

  const formatRemaining = (iso: string) => {
    const diff = new Date(iso).getTime() - now;
    if (Number.isNaN(diff)) return iso;
    if (diff <= 0) return 'Live / Started';
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  };

  return (
    <div className="space-y-6">
      {events.length > 0 && (
        <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {events.slice(0, 6).map((ev) => (
            <div
              key={ev.id}
              className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm truncate">{ev.title}</h3>
                <Clock className="w-4 h-4 text-orange-500 shrink-0" />
              </div>
              <p className="font-mono text-lg font-extrabold nexora-gradient-text tabular-nums">
                {formatRemaining(ev.startsAt)}
              </p>
              <p className="text-xs text-zinc-500 truncate">
                {ev.location || 'Online'} · {ev.attendeesCount} attending
              </p>
            </div>
          ))}
        </div>
      )}
      <EventsView />
    </div>
  );
}

/* ===================== 18. FUTURE MESSAGE ===================== */
interface ScheduledMsg {
  id: string;
  toUid: string;
  text: string;
  deliverAt: string;
  sent: boolean;
}

function FutureMessageScreen({ onOpenConversation }: { onOpenConversation: (convId: string) => void }) {
  const { user, profilesMap, getFriendUids, openDirectConversation, showToast } = useNexora();
  const myUid = user?.uid || '';
  const storageKey = `nexora_future_msgs_${myUid}`;
  const [items, setItems] = useState<ScheduledMsg[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || '[]');
    } catch {
      return [];
    }
  });
  const friends = getFriendUids(myUid)
    .map((id) => profilesMap[id])
    .filter(Boolean);
  const [toUid, setToUid] = useState(friends[0]?.uid || '');
  const [text, setText] = useState('');
  const [deliverAt, setDeliverAt] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  const [sendingId, setSendingId] = useState<string | null>(null);

  const persist = (next: ScheduledMsg[]) => {
    setItems(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };

  const handleSave = () => {
    const recipient = toUid || friends[0]?.uid;
    if (!recipient || !text.trim()) return;
    persist([
      { id: `${Date.now()}`, toUid: recipient, text: text.trim(), deliverAt, sent: false },
      ...items,
    ]);
    setText('');
    showToast('Future message queued!', 'success');
  };

  const handleDeliverNow = async (item: ScheduledMsg) => {
    if (!myUid) return;
    setSendingId(item.id);
    try {
      const cid = await openDirectConversation(item.toUid);
      await addDoc(collection(db, 'conversations', cid, 'messages'), {
        senderUid: myUid,
        kind: 'text',
        text: item.text.slice(0, 2000),
        status: 'sent',
        isEdited: false,
        isDeleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'conversations', cid), {
        lastMessageText: item.text.slice(0, 300),
        lastMessageSenderUid: myUid,
        updatedAt: serverTimestamp(),
      });
      persist(items.map((x) => (x.id === item.id ? { ...x, sent: true } : x)));
      showToast('Message delivered to chat!', 'success');
      onOpenConversation(cid);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'messages');
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3.5">
        <div>
          <h2 className="font-display font-bold text-lg">Compose a Future Message</h2>
          <p className="text-xs text-zinc-500">Prepare a birthday wish or note for a friend and deliver it directly into chat when ready.</p>
        </div>
        {friends.length === 0 ? (
          <p className="text-xs text-zinc-500">Add a mutual friend first to compose a future message.</p>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                value={toUid || friends[0]?.uid || ''}
                onChange={(e) => setToUid(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm font-medium"
              >
                {friends.map((f) => (
                  <option key={f.uid} value={f.uid}>
                    {f.displayName} (@{f.username})
                  </option>
                ))}
              </select>
              <input
                type="datetime-local"
                value={deliverAt}
                onChange={(e) => setDeliverAt(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-mono"
              />
            </div>
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write your message..."
              className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <button
              type="button"
              onClick={handleSave}
              disabled={!text.trim()}
              className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold disabled:opacity-50"
            >
              Queue Future Message
            </button>
          </>
        )}
      </div>

      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((it) => {
            const friend = profilesMap[it.toUid];
            return (
              <div
                key={it.id}
                className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-zinc-500">
                    To <span className="font-semibold text-zinc-900 dark:text-white">{friend?.displayName || 'Friend'}</span>
                    {' · '}
                    <span className="font-mono">{it.deliverAt.replace('T', ' ')}</span>
                    {it.sent ? ' · Delivered' : ''}
                  </p>
                  <p className="text-sm mt-1 whitespace-pre-wrap">{it.text}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!it.sent && (
                    <button
                      type="button"
                      onClick={() => handleDeliverNow(it)}
                      disabled={sendingId === it.id}
                      className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" /> {sendingId === it.id ? 'Sending...' : 'Send Now'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => persist(items.filter((x) => x.id !== it.id))}
                    aria-label="Delete message"
                    className="p-2 text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ===================== 19. GROUP ACTIVITIES ===================== */
function GroupActivitiesScreen({ onOpenConversation }: { onOpenConversation: (convId: string) => void }) {
  const { user, profilesMap, getFriendUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [groups, setGroups] = useState<ConversationDoc[]>([]);
  const [title, setTitle] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const friends = getFriendUids(myUid)
    .map((id) => profilesMap[id])
    .filter(Boolean);

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'conversations'), where('members', 'array-contains', myUid), limit(50)),
      (snap) => {
        setGroups(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ConversationDoc, 'id'>) }))
            .filter((c) => c.isGroup)
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );
    return unsub;
  }, [myUid]);

  const handleCreateGroup = async () => {
    if (!myUid || !title.trim() || selected.length === 0 || creating) return;
    setCreating(true);
    try {
      const ref = await addDoc(collection(db, 'conversations'), {
        isGroup: true,
        title: title.trim().slice(0, 80),
        members: Array.from(new Set([myUid, ...selected])),
        createdBy: myUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setSelected([]);
      showToast('Group activity chat created!', 'success');
      onOpenConversation(ref.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'conversations');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3.5">
        <h2 className="font-display font-bold text-lg">Start a Group Activity Chat</h2>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Group name (e.g. Weekend Hike, Study Session)"
          className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        {friends.length === 0 ? (
          <p className="text-xs text-zinc-500">Add mutual friends to create a group activity chat.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {friends.map((f) => {
              const active = selected.includes(f.uid);
              return (
                <button
                  key={f.uid}
                  type="button"
                  onClick={() =>
                    setSelected((prev) => (active ? prev.filter((id) => id !== f.uid) : [...prev, f.uid]))
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'nexora-gradient text-white'
                      : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {active && <Check className="w-3 h-3" />} {f.displayName}
                </button>
              );
            })}
          </div>
        )}
        <button
          type="button"
          onClick={handleCreateGroup}
          disabled={creating || !title.trim() || selected.length === 0}
          className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold disabled:opacity-50"
        >
          {creating ? 'Creating...' : 'Create Group Chat'}
        </button>
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <h3 className="text-sm font-display font-bold">Your Active Groups ({groups.length})</h3>
        {groups.length === 0 ? (
          <p className="text-xs text-zinc-500">No group chats yet.</p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onOpenConversation(g.id)}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:opacity-90"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl nexora-gradient text-white flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{g.title || 'Group Chat'}</p>
                    <p className="text-xs text-zinc-500 truncate">
                      {g.members.length} members{g.lastMessageText ? ` · ${g.lastMessageText}` : ''}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 shrink-0">Open</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ===================== MAIN SCREEN ROUTER ===================== */
export function UniverseFeatureScreenRouter(props: UniverseScreenRouterProps) {
  const { feature } = props;

  if (feature.status === 'coming_soon') {
    return (
      <UniverseComingSoon
        feature={feature}
        isTracked={props.isTracked}
        onToggleTrack={props.onToggleTrack}
        onBack={props.onBack}
        onOpenFeature={props.onOpenFeature}
      />
    );
  }

  const renderScreen = () => {
    switch (feature.id) {
      // Basic & Core
      case 'explore-hub':
        return (
          <ExploreView
            onOpenProfile={props.onOpenProfile}
            onOpenMusic={() => props.onOpenFeature('music-room')}
            onSharePostToMessage={props.onSharePostToMessage}
          />
        );
      case 'music-room':
        return (
          <div className="max-w-3xl mx-auto rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 min-h-[70vh]">
            <MusicLibrary embedded />
          </div>
        );
      case 'community-challenges':
      case 'fan-universe-rooms':
        return <CommunitiesView />;

      // AI Universe
      case 'nexora-chatgpt':
      case 'nexora-gemini':
        return <AskChatGptView />;
      case 'ai-twin':
        return <AITwinScreen />;
      case 'dream-builder':
        return <DreamBuilderScreen />;
      case 'life-assistant':
        return <AiPersonalAssistantScreen />;
      case 'world-intelligence-radar':
        return <WorldIntelligenceRadarScreen />;
      case 'trust-shield-ai':
        return <TrustShieldAiScreen />;

      // Message Universe — 2040
      case 'universal-language-bridge':
        return <UniversalLanguageBridgeScreen />;
      case 'ai-message-twin':
        return <AIMessageTwinScreen onOpenConversation={props.onOpenConversation} />;
      case 'voice-to-text':
        return <VoiceToTextScreen />;
      case 'ai-group-summaries':
        return <ConversationAiToolsScreen mode="summary" />;
      case 'memory-messenger':
        return <ConversationAiToolsScreen mode="memory" />;
      case 'future-message':
        return <FutureMessageScreen onOpenConversation={props.onOpenConversation} />;
      case 'group-activities':
        return <GroupActivitiesScreen onOpenConversation={props.onOpenConversation} />;
      case 'audio-video-calls':
        return <AudioVideoCallHubScreen onStartChat={props.onStartChat} />;
      case 'holochat-3d':
        return <HoloChat3DScreen onStartChat={props.onStartChat} />;
      case 'parallel-chat-world':
        return <ParallelChatWorldScreen />;
      case 'shared-albums':
        return <SharedMediaRoomsScreen />;

      // Reels Universe — 2040
      case 'parallel-reel':
      case 'mindmatch-discovery':
        return <ReelsView onOpenProfile={props.onOpenProfile} />;
      case 'dream-to-reel':
        return <DreamToReelScreen />;
      case 'reality-reels':
        return <RealityReelsScreen />;
      case 'ai-video-editor':
        return <AiVideoEditorScreen />;

      // Friend Universe — 2040 (Mutual Friends only)
      case 'friendship-galaxy':
        return <FriendshipGalaxyScreen onOpenProfile={props.onOpenProfile} onStartChat={props.onStartChat} />;
      case 'friendship-dna':
        return <FriendshipDNAScreen onOpenProfile={props.onOpenProfile} onStartChat={props.onStartChat} />;
      case 'interest-bridge':
        return <InterestBridgeScreen onOpenProfile={props.onOpenProfile} />;
      case 'friend-anniversaries':
        return <FriendAnniversariesScreen onStartChat={props.onStartChat} />;
      case 'trusted-circle':
        return <TrustedCircleScreen onStartChat={props.onStartChat} onOpenProfile={props.onOpenProfile} />;
      case 'shared-memories':
        return (
          <SharedMemoriesScreen
            onOpenProfile={props.onOpenProfile}
            onSharePostToMessage={props.onSharePostToMessage}
          />
        );
      case 'friendverse-rooms':
        return <FriendVerseRoomsScreen onStartChat={props.onStartChat} />;

      // Sports Universe — Global Sports Center
      case 'live-score-center':
        return <LiveScoreCenterScreen onJumpToPredict={() => props.onOpenFeature('score-prediction')} />;
      case 'football-universe':
        return <LiveScoreCenterScreen initialSport="football" onJumpToPredict={() => props.onOpenFeature('score-prediction')} />;
      case 'football-intelligence':
        return <FootballIntelligenceScreen />;
      case 'cricket-universe':
        return <LiveScoreCenterScreen initialSport="cricket" onJumpToPredict={() => props.onOpenFeature('score-prediction')} />;
      case 'basketball-universe':
        return <LiveScoreCenterScreen initialSport="basketball" onJumpToPredict={() => props.onOpenFeature('score-prediction')} />;
      case 'live-match-timeline':
        return <LiveScoreCenterScreen showTimelineExpanded onJumpToPredict={() => props.onOpenFeature('score-prediction')} />;
      case 'score-prediction':
        return <ScorePredictionArenaScreen />;
      case 'league-explorer':
        return <LeagueExplorerScreen />;
      case 'sports-news-radar':
        return <SportsNewsRadarScreen />;
      case 'ai-match-predictor':
        return <SportsAiLabScreen mode="predictor" />;
      case 'match-comparison-lab':
        return <SportsAiLabScreen mode="compare" />;
      case 'sports-quiz-arena':
        return <SportsAiLabScreen mode="quiz" />;
      case 'global-sports-calendar':
        return <GlobalSportsCalendarScreen />;
      case 'watch-together':
        return <WatchTogetherScreen />;

      // Advanced, Digital World & Future Lab
      case 'social-time-machine':
        return <SocialTimeMachineScreen />;
      case 'time-capsule':
        return <TimeCapsule2040Screen />;
      case 'social-passport':
        return <SocialPassportScreen />;
      case 'digital-identity':
        return <DigitalIdentityScreen onOpenSettings={props.onOpenSettings} />;
      case 'global-connection-map':
        return <NexoraWorldMapScreen onOpenProfile={props.onOpenProfile} />;
      case 'parallel-life':
        return <ParallelLifeScreen />;
      case 'memory-galaxy':
        return <MemoryGalaxyScreen />;
      case 'nexora-metacity':
        return <NexoraMetaCityScreen onOpenFeature={props.onOpenFeature} />;
      case 'virtual-sports-arena':
        return <VirtualSportsArenaScreen />;
      case 'emotion-rooms':
        return <EmotionRoomsScreen />;

      // Creator Universe
      case 'ai-creator-studio':
        return <AICreatorStudioScreen onOpenProfile={props.onOpenProfile} onStartChat={props.onStartChat} />;
      case 'creator-studio-40':
        return <CreatorStudio40Suite onOpenProfile={props.onOpenProfile} onStartChat={props.onStartChat} />;
      case 'dual-creator':
        return <DualCreatorStudioScreen />;
      case 'world-story':
        return (
          <WorldStoryScreen
            onOpenProfile={props.onOpenProfile}
            onSharePostToMessage={props.onSharePostToMessage}
          />
        );
      case 'creator-portfolio':
        return <CreatorPortfolioScreen />;
      case 'smart-post-scheduler':
        return <SmartPostSchedulerScreen />;
      case 'talent-show':
        return <DigitalTalentShowPanel />;

      // Learning Universe & NEXORA 4.0 Suites
      case 'future-academy':
        return <FutureAcademyProScreen />;
      case 'social-missions':
        return <SocialMissionsScreen />;
      case 'event-countdown':
        return <EventCountdownScreen />;
      case 'achievement-center':
        return <AchievementCenterScreen />;
      case 'live-quiz-battle':
        return <MultiplayerQuizBattleScreen />;
      case 'friendship-goals':
        return <FriendshipGoalsWidget />;
      case 'my-digital-world':
        return <MyDigitalWorldPanel onOpenFeature={props.onOpenFeature} />;
      case 'ai-recommendations':
        return <AiContentRecommendationsCard />;
      case 'language-practice':
        return <AiLanguagePracticePanel />;
      case 'mini-games':
        return <MultiplayerMiniGamesPanel />;
      case 'music-challenge':
        return <MusicDiscoveryChallengePanel />;

      default:
        return (
          <UniverseComingSoon
            feature={feature}
            isTracked={props.isTracked}
            onToggleTrack={props.onToggleTrack}
            onBack={props.onBack}
            onOpenFeature={props.onOpenFeature}
          />
        );
    }
  };

  return <Suspense fallback={<ScreenLoader />}>{renderScreen()}</Suspense>;
}
