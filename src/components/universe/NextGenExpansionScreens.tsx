import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Sparkles,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Loader2,
  Square,
  Orbit,
  Camera,
  Upload,
  Lock,
  Unlock,
  Calendar,
  Trophy,
  RefreshCw,
  GraduationCap,
  Award,
  Images,
  Search,
  RotateCcw,
  AlertCircle,
  Copy,
  Send,
  X,
} from 'lucide-react';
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
import { db, handleFirestoreError, isSafeUrl, OperationType } from '../../lib/firebase';
import {
  fetchSportsScoreboard,
  fetchSportsStandings,
  streamNexoraAI,
  uploadMediaFiles,
  type SportsMatch,
  type SportsStandingRow,
} from '../../lib/api';
import { useNexora } from '../../context/NexoraContext';
import { Avatar } from '../Avatar';
import type { PostDoc, StoryDoc, Profile as UserProfile } from '../../types';

function getMs(ts: unknown): number {
  return (ts as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
}

interface VaultItemDoc {
  id: string;
  uid: string;
  kind: 'task' | 'parallel_life' | 'academy_lesson' | 'dream' | 'planner' | 'study_schedule' | 'friendship_goal';
  title: string;
  payloadJson: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

function useUserVault(myUid: string, kind: VaultItemDoc['kind']) {
  const [items, setItems] = useState<VaultItemDoc[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'userVault', myUid, 'items'), where('kind', '==', kind), limit(80)),
      (snap) => {
        setItems(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<VaultItemDoc, 'id'>) }))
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
  }, [myUid, kind]);

  return { items, loading };
}

/* ==================== 1. NEXORA WORLD MAP ==================== */
// Voluntary location-to-coordinate lookup (zero GPS tracking)
const CITY_COORDS: Record<string, { lat: number; lon: number; label: string; region: string }> = {
  achham: { lat: 29.11, lon: 81.24, label: 'Achham, Nepal', region: 'Asia' },
  binayak: { lat: 29.08, lon: 81.39, label: 'Binayak, Nepal', region: 'Asia' },
  kathmandu: { lat: 27.71, lon: 85.32, label: 'Kathmandu, Nepal', region: 'Asia' },
  pokhara: { lat: 28.21, lon: 83.99, label: 'Pokhara, Nepal', region: 'Asia' },
  lalitpur: { lat: 27.66, lon: 85.32, label: 'Lalitpur, Nepal', region: 'Asia' },
  biratnagar: { lat: 26.45, lon: 87.27, label: 'Biratnagar, Nepal', region: 'Asia' },
  dhangadhi: { lat: 28.70, lon: 80.59, label: 'Dhangadhi, Nepal', region: 'Asia' },
  nepal: { lat: 28.39, lon: 84.12, label: 'Nepal', region: 'Asia' },
  delhi: { lat: 28.61, lon: 77.21, label: 'New Delhi, India', region: 'Asia' },
  mumbai: { lat: 19.08, lon: 72.88, label: 'Mumbai, India', region: 'Asia' },
  bangalore: { lat: 12.97, lon: 77.59, label: 'Bengaluru, India', region: 'Asia' },
  india: { lat: 20.59, lon: 78.96, label: 'India', region: 'Asia' },
  tokyo: { lat: 35.68, lon: 139.69, label: 'Tokyo, Japan', region: 'Asia' },
  japan: { lat: 36.20, lon: 138.25, label: 'Japan', region: 'Asia' },
  seoul: { lat: 37.56, lon: 126.98, label: 'Seoul, South Korea', region: 'Asia' },
  singapore: { lat: 1.35, lon: 103.82, label: 'Singapore', region: 'Asia' },
  dubai: { lat: 25.20, lon: 55.27, label: 'Dubai, UAE', region: 'Asia' },
  doha: { lat: 25.29, lon: 51.53, label: 'Doha, Qatar', region: 'Asia' },
  london: { lat: 51.51, lon: -0.13, label: 'London, UK', region: 'Europe' },
  uk: { lat: 54.0, lon: -2.0, label: 'United Kingdom', region: 'Europe' },
  paris: { lat: 48.86, lon: 2.35, label: 'Paris, France', region: 'Europe' },
  berlin: { lat: 52.52, lon: 13.40, label: 'Berlin, Germany', region: 'Europe' },
  madrid: { lat: 40.42, lon: -3.70, label: 'Madrid, Spain', region: 'Europe' },
  barcelona: { lat: 41.39, lon: 2.17, label: 'Barcelona, Spain', region: 'Europe' },
  rome: { lat: 41.90, lon: 12.50, label: 'Rome, Italy', region: 'Europe' },
  'new york': { lat: 40.71, lon: -74.01, label: 'New York, USA', region: 'Americas' },
  'los angeles': { lat: 34.05, lon: -118.24, label: 'Los Angeles, USA', region: 'Americas' },
  'san francisco': { lat: 37.77, lon: -122.42, label: 'San Francisco, USA', region: 'Americas' },
  chicago: { lat: 41.88, lon: -87.63, label: 'Chicago, USA', region: 'Americas' },
  usa: { lat: 39.83, lon: -98.58, label: 'United States', region: 'Americas' },
  toronto: { lat: 43.65, lon: -79.38, label: 'Toronto, Canada', region: 'Americas' },
  canada: { lat: 56.13, lon: -106.35, label: 'Canada', region: 'Americas' },
  'sao paulo': { lat: -23.55, lon: -46.63, label: 'São Paulo, Brazil', region: 'Americas' },
  brazil: { lat: -14.23, lon: -51.92, label: 'Brazil', region: 'Americas' },
  buenos: { lat: -34.60, lon: -58.38, label: 'Buenos Aires, Argentina', region: 'Americas' },
  sydney: { lat: -33.87, lon: 151.21, label: 'Sydney, Australia', region: 'Oceania' },
  melbourne: { lat: -37.81, lon: 144.96, label: 'Melbourne, Australia', region: 'Oceania' },
  australia: { lat: -25.27, lon: 133.78, label: 'Australia', region: 'Oceania' },
  cairo: { lat: 30.04, lon: 31.24, label: 'Cairo, Egypt', region: 'Africa' },
  lagos: { lat: 6.52, lon: 3.38, label: 'Lagos, Nigeria', region: 'Africa' },
  nairobi: { lat: -1.29, lon: 36.82, label: 'Nairobi, Kenya', region: 'Africa' },
};

function geocodeLocation(loc: string): { lat: number; lon: number; label: string; region: string } | null {
  const lower = loc.toLowerCase().trim();
  if (!lower) return null;
  for (const [key, val] of Object.entries(CITY_COORDS)) {
    if (lower.includes(key)) return val;
  }
  return null;
}

function projectToSvg(lat: number, lon: number, w = 800, h = 400) {
  const x = ((lon + 180) / 360) * w;
  const y = ((90 - lat) / 180) * h;
  return { x, y };
}

export function NexoraWorldMapScreen({ onOpenProfile }: { onOpenProfile: (uid: string) => void }) {
  const { profilesList, onlineUids } = useNexora();
  const [regionFilter, setRegionFilter] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCluster, setSelectedCluster] = useState<string | null>(null);

  const { clusters, unmapped } = useMemo(() => {
    const map = new Map<
      string,
      { label: string; region: string; lat: number; lon: number; members: UserProfile[] }
    >();
    const other: UserProfile[] = [];
    for (const p of profilesList) {
      const loc = (p.location || '').trim();
      if (!loc) continue;
      if (searchTerm.trim() && !`${p.displayName} ${loc}`.toLowerCase().includes(searchTerm.toLowerCase())) {
        continue;
      }
      const geo = geocodeLocation(loc);
      if (!geo) {
        other.push(p);
        continue;
      }
      if (regionFilter !== 'All' && geo.region !== regionFilter) continue;
      const existing = map.get(geo.label);
      if (existing) existing.members.push(p);
      else map.set(geo.label, { ...geo, members: [p] });
    }
    return {
      clusters: Array.from(map.values()).sort((a, b) => b.members.length - a.members.length),
      unmapped: other,
    };
  }, [profilesList, regionFilter, searchTerm]);

  const activeCluster = clusters.find((c) => c.label === selectedCluster) || clusters[0] || null;

  return (
    <div className="max-w-5xl mx-auto w-full space-y-4">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <MapPin className="w-5 h-5 text-purple-500" /> NEXORA World Map
          </h2>
          <p className="text-xs text-zinc-500">
            Plots real member cities strictly from voluntary profile location fields (zero GPS tracking).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search city or member..."
            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          {['All', 'Asia', 'Europe', 'Americas', 'Oceania', 'Africa'].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRegionFilter(r)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold ${
                regionFilter === r ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-3xl bg-[#0D1021] border border-zinc-800 overflow-hidden p-3 sm:p-4">
        <svg viewBox="0 0 800 400" className="w-full h-auto rounded-2xl bg-gradient-to-b from-[#101631] to-[#0B0E1D]">
          {/* Subtle lat/lon graticule */}
          {[80, 140, 200, 260, 320].map((y) => (
            <line key={y} x1="0" y1={y} x2="800" y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
          ))}
          {[100, 200, 300, 400, 500, 600, 700].map((x) => (
            <line key={x} x1={x} y1="0" x2={x} y2="400" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
          ))}
          {/* Simplified stylized continent silhouettes */}
          <path d="M90,75 L235,60 L265,120 L215,175 L155,180 L110,130 Z" fill="rgba(168,85,247,0.16)" stroke="rgba(168,85,247,0.35)" strokeWidth="1" />
          <path d="M210,205 L295,220 L285,320 L240,360 L205,290 Z" fill="rgba(236,72,153,0.14)" stroke="rgba(236,72,153,0.32)" strokeWidth="1" />
          <path d="M365,65 L485,60 L495,125 L370,135 Z" fill="rgba(168,85,247,0.16)" stroke="rgba(168,85,247,0.35)" strokeWidth="1" />
          <path d="M375,150 L485,155 L465,305 L405,315 L365,220 Z" fill="rgba(249,115,22,0.14)" stroke="rgba(249,115,22,0.32)" strokeWidth="1" />
          <path d="M495,65 L710,70 L725,185 L575,215 L500,155 Z" fill="rgba(168,85,247,0.20)" stroke="rgba(236,72,153,0.4)" strokeWidth="1" />
          <path d="M625,250 L735,255 L725,335 L635,330 Z" fill="rgba(249,115,22,0.15)" stroke="rgba(249,115,22,0.32)" strokeWidth="1" />

          {/* Founder origin subtle marker (Achham, Nepal) */}
          {(() => {
            const pt = projectToSvg(29.11, 81.24);
            return (
              <g>
                <circle cx={pt.x} cy={pt.y} r="10" fill="rgba(249,115,22,0.18)" />
                <circle cx={pt.x} cy={pt.y} r="3.5" fill="#F97316" />
              </g>
            );
          })()}

          {/* Real member city clusters */}
          {clusters.map((c) => {
            const pt = projectToSvg(c.lat, c.lon);
            const isSel = activeCluster?.label === c.label;
            const hasOnline = c.members.some((m) => onlineUids.has(m.uid));
            return (
              <g
                key={c.label}
                className="cursor-pointer"
                onClick={() => setSelectedCluster(c.label)}
              >
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSel ? 18 : 12}
                  fill={hasOnline ? 'rgba(236,72,153,0.28)' : 'rgba(168,85,247,0.24)'}
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSel ? 8 : 6}
                  fill={hasOnline ? '#EC4899' : '#A855F7'}
                  stroke="#fff"
                  strokeWidth="1.5"
                />
                <text
                  x={pt.x}
                  y={pt.y - 12}
                  textAnchor="middle"
                  fill="#fff"
                  fontSize="9"
                  fontWeight="600"
                >
                  {c.label.split(',')[0]} ({c.members.length})
                </text>
              </g>
            );
          })}
        </svg>
        <div className="mt-2.5 flex flex-wrap items-center justify-between text-[11px] text-zinc-400 px-1">
          <span>{clusters.length} mapped city cluster{clusters.length === 1 ? '' : 's'} · Orange beacon: Achham, Nepal (NEXORA origin)</span>
          <span>Update your profile location to appear on the map</span>
        </div>
      </div>

      {activeCluster ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
          <h3 className="font-display font-bold text-base">
            {activeCluster.label} · {activeCluster.members.length} member{activeCluster.members.length === 1 ? '' : 's'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {activeCluster.members.map((m) => (
              <button
                key={m.uid}
                type="button"
                onClick={() => onOpenProfile(m.uid)}
                className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900 hover:bg-purple-500/10 flex items-center gap-3 text-left transition-colors"
              >
                <Avatar src={m.photoURL} name={m.displayName} size="sm" showStatus isOnline={onlineUids.has(m.uid)} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{m.displayName}</p>
                  <p className="text-[11px] text-zinc-500 truncate">@{m.username}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-8 text-center text-sm text-zinc-500">
          No member profiles have added a mapped city yet. Add your city in Profile → Edit Profile to appear here!
        </div>
      )}

      {unmapped.length > 0 && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
          <p className="text-xs font-semibold text-zinc-500">Other custom profile locations ({unmapped.length})</p>
          <div className="flex flex-wrap gap-2">
            {unmapped.map((m) => (
              <button
                key={m.uid}
                type="button"
                onClick={() => onOpenProfile(m.uid)}
                className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium"
              >
                {m.displayName} · <span className="text-zinc-500">{m.location}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 2. AI PERSONAL ASSISTANT (FIRESTORE SYNCED) ==================== */
interface TaskPayload {
  done: boolean;
  priority: 'low' | 'medium' | 'high';
  due?: string;
}

export function AiPersonalAssistantScreen() {
  const { user, myProfile, showToast } = useNexora();
  const myUid = user?.uid || '';
  const { items: tasks, loading } = useUserVault(myUid, 'task');
  const { items: plans } = useUserVault(myUid, 'planner');
  const { items: studySchedules } = useUserVault(myUid, 'study_schedule');

  const [modeTab, setModeTab] = useState<'tasks' | 'planner' | 'study'>('tasks');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [coachPrompt, setCoachPrompt] = useState('');
  const [coachReply, setCoachReply] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [plannerGoal, setPlannerGoal] = useState('');
  const [plannerOut, setPlannerOut] = useState('');
  const [studySubject, setStudySubject] = useState('');
  const [studyHours, setStudyHours] = useState('2 hours/day');
  const [studyOut, setStudyOut] = useState('');
  const [planBusy, setPlanBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const parsePayload = (raw: string): TaskPayload => {
    try {
      const p = JSON.parse(raw) as Partial<TaskPayload>;
      return { done: Boolean(p.done), priority: p.priority || 'medium', due: p.due };
    } catch {
      return { done: false, priority: 'medium' };
    }
  };

  const handleAddTask = async () => {
    if (!title.trim() || !myUid) return;
    const clean = title.trim().slice(0, 160);
    setTitle('');
    try {
      await addDoc(collection(db, 'userVault', myUid, 'items'), {
        uid: myUid,
        kind: 'task',
        title: clean,
        payloadJson: JSON.stringify({ done: false, priority }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setTitle(clean);
      showToast(err instanceof Error ? err.message : 'Failed to save task.', 'error');
    }
  };

  const toggleTask = async (item: VaultItemDoc) => {
    const p = parsePayload(item.payloadJson);
    await updateDoc(doc(db, 'userVault', myUid, 'items', item.id), {
      payloadJson: JSON.stringify({ ...p, done: !p.done }),
      updatedAt: serverTimestamp(),
    });
  };

  const handleCoach = async (customPrompt?: string) => {
    const q = (customPrompt ?? coachPrompt).trim();
    if (!q || streaming) return;
    setStreaming(true);
    setCoachReply('');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const openTasks = tasks
      .filter((t) => !parsePayload(t.payloadJson).done)
      .slice(0, 10)
      .map((t) => `- [${parsePayload(t.payloadJson).priority}] ${t.title}`)
      .join('\n');
    try {
      await streamNexoraAI({
        mode: 'chat',
        prompt: `You are ${myProfile?.displayName || 'the user'}'s calm, practical NEXORA AI Personal Assistant.\nCurrent open tasks:\n${openTasks || '(none yet)'}\n\nUser request: ${q}`,
        signal: ctrl.signal,
        onToken: (_d, full) => setCoachReply(full),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assistant error.', 'error');
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const generateDailyPlan = async () => {
    if (!myUid || !plannerGoal.trim() || planBusy) return;
    setPlanBusy(true);
    setPlannerOut('');
    try {
      const openTasks = tasks.filter((t) => !parsePayload(t.payloadJson).done).slice(0, 8).map((t) => t.title).join(', ');
      const res = await streamNexoraAI({
        mode: 'chat',
        prompt: `Create a realistic time-blocked AI Daily Planner for ${myProfile?.displayName || 'the user'}.
Main goal today: ${plannerGoal.trim()}
Open tasks: ${openTasks || 'General productivity'}
Structure cleanly into Morning, Afternoon, Evening, and Break Checkpoints.`,
        onToken: (_d, full) => setPlannerOut(full),
      });
      await addDoc(collection(db, 'userVault', myUid, 'items'), {
        uid: myUid,
        kind: 'planner',
        title: plannerGoal.trim().slice(0, 160),
        payloadJson: JSON.stringify({ text: res.text }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPlannerGoal('');
      showToast('Daily plan saved to your vault!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Planner failed.', 'error');
    } finally {
      setPlanBusy(false);
    }
  };

  const generateStudySchedule = async () => {
    if (!myUid || !studySubject.trim() || planBusy) return;
    setPlanBusy(true);
    setStudyOut('');
    try {
      const res = await streamNexoraAI({
        mode: 'chat',
        prompt: `Build a 7-day AI Study Schedule for "${studySubject.trim()}" at ${studyHours}.
Include daily topics, active recall checkpoints, and short review sessions.`,
        onToken: (_d, full) => setStudyOut(full),
      });
      await addDoc(collection(db, 'userVault', myUid, 'items'), {
        uid: myUid,
        kind: 'study_schedule',
        title: `${studySubject.trim()} (${studyHours})`.slice(0, 160),
        payloadJson: JSON.stringify({ text: res.text }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStudySubject('');
      showToast('Study schedule saved!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Study planner failed.', 'error');
    } finally {
      setPlanBusy(false);
    }
  };

  const doneCount = tasks.filter((t) => parsePayload(t.payloadJson).done).length;

  return (
    <div className="max-w-5xl mx-auto w-full space-y-5">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            ['tasks', 'AI Personal Organizer'],
            ['planner', 'AI Daily Planner'],
            ['study', 'AI Study Schedule'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setModeTab(id)}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-display font-semibold shrink-0 ${
              modeTab === id ? 'nexora-gradient text-white' : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {modeTab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-lg">Daily Focus Tasks</h2>
                <p className="text-xs text-zinc-500">Synced securely to your private Firestore vault across devices.</p>
              </div>
              <span className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400">
                {doneCount}/{tasks.length} done
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddTask();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Add a task or habit..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                className="px-2.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
              >
                <option value="high">High</option>
                <option value="medium">Med</option>
                <option value="low">Low</option>
              </select>
              <button type="submit" disabled={!title.trim()} className="px-3.5 py-2 rounded-xl nexora-gradient text-white disabled:opacity-50">
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {loading ? (
              <div className="py-8 flex justify-center"><Loader2 className="w-4 h-4 animate-spin text-purple-500" /></div>
            ) : tasks.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-8">No tasks yet. Add your first focus item above.</p>
            ) : (
              <div className="space-y-2 max-h-[44vh] overflow-y-auto">
                {tasks.map((t) => {
                  const p = parsePayload(t.payloadJson);
                  return (
                    <div key={t.id} className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900">
                      <button type="button" onClick={() => toggleTask(t)} className="flex items-center gap-2.5 text-left flex-1 min-w-0">
                        {p.done ? (
                          <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-zinc-400 shrink-0" />
                        )}
                        <span className={`text-sm truncate ${p.done ? 'line-through text-zinc-400' : ''}`}>{t.title}</span>
                        <span
                          className={`text-[10px] font-bold uppercase ml-auto shrink-0 ${
                            p.priority === 'high' ? 'text-rose-500' : p.priority === 'medium' ? 'text-amber-500' : 'text-zinc-400'
                          }`}
                        >
                          {p.priority}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDoc(doc(db, 'userVault', myUid, 'items', t.id))}
                        aria-label="Delete task"
                        className="p-1.5 text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-500" /> AI Personal Coach
              </h2>
              <p className="text-xs text-zinc-500">Reads your open tasks to build a realistic schedule or break down goals.</p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Build a 3-hour focus schedule from my tasks',
                'Which task should I do first and why?',
                'Give me a 2-minute motivation boost',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={streaming}
                  onClick={() => {
                    setCoachPrompt(preset);
                    handleCoach(preset);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-purple-500/15 text-[11px] font-medium"
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-[200px] max-h-[38vh] overflow-y-auto rounded-2xl bg-zinc-50 dark:bg-[#0E111B] border border-zinc-200 dark:border-zinc-800 p-4 text-sm whitespace-pre-wrap leading-relaxed">
              {coachReply ? (
                coachReply
              ) : streaming ? (
                <span className="inline-flex items-center gap-2 text-xs text-purple-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Planning your day...
                </span>
              ) : (
                <span className="text-xs text-zinc-500">Ask your assistant to prioritize tasks, plan your week, or draft a routine.</span>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCoach();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={coachPrompt}
                onChange={(e) => setCoachPrompt(e.target.value)}
                placeholder="Ask your AI Personal Assistant..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              {streaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Square className="w-3 h-3 fill-current" /> Stop
                </button>
              ) : (
                <button type="submit" disabled={!coachPrompt.trim()} className="px-4 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50">
                  <Send className="w-4 h-4" />
                </button>
              )}
            </form>
          </div>
        </div>
      )}

      {modeTab === 'planner' && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display font-bold text-lg">AI Daily Planner</h2>
            <p className="text-xs text-zinc-500">Generates a realistic time-blocked schedule synced to your private Firestore vault.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={plannerGoal}
              onChange={(e) => setPlannerGoal(e.target.value)}
              placeholder="What is your #1 priority today? (e.g. Finish Android APK testing & gym)"
              className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm"
            />
            <button
              type="button"
              onClick={generateDailyPlan}
              disabled={planBusy || !plannerGoal.trim()}
              className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {planBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
              Build &amp; Save Plan
            </button>
          </div>
          {plannerOut && (
            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-4 text-sm whitespace-pre-wrap leading-relaxed">{plannerOut}</div>
          )}
          <div className="space-y-2.5">
            {plans.map((pl) => {
              let txt = '';
              try {
                txt = (JSON.parse(pl.payloadJson) as { text?: string }).text || '';
              } catch {
                txt = pl.payloadJson;
              }
              return (
                <div key={pl.id} className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm">{pl.title}</h3>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'userVault', myUid, 'items', pl.id))}
                      aria-label="Delete plan"
                      className="p-1 text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs whitespace-pre-wrap text-zinc-700 dark:text-zinc-300 leading-relaxed">{txt}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {modeTab === 'study' && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display font-bold text-lg">AI Study Schedule</h2>
            <p className="text-xs text-zinc-500">Build a structured 7-day study roadmap with daily checkpoints synced to your vault.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={studySubject}
              onChange={(e) => setStudySubject(e.target.value)}
              placeholder="Subject or skill (e.g. Kotlin Coroutines, Calculus, IELTS)"
              className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm"
            />
            <select
              value={studyHours}
              onChange={(e) => setStudyHours(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
            >
              <option>45 mins/day</option>
              <option>1 hour/day</option>
              <option>2 hours/day</option>
              <option>4 hours/day</option>
            </select>
            <button
              type="button"
              onClick={generateStudySchedule}
              disabled={planBusy || !studySubject.trim()}
              className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {planBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <GraduationCap className="w-4 h-4" />}
              Generate Schedule
            </button>
          </div>
          {studyOut && (
            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-4 text-sm whitespace-pre-wrap leading-relaxed">{studyOut}</div>
          )}
          <div className="space-y-2.5">
            {studySchedules.map((sc) => {
              let txt = '';
              try {
                txt = (JSON.parse(sc.payloadJson) as { text?: string }).text || '';
              } catch {
                txt = sc.payloadJson;
              }
              return (
                <div key={sc.id} className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm">{sc.title}</h3>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'userVault', myUid, 'items', sc.id))}
                      aria-label="Delete study schedule"
                      className="p-1 text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs whitespace-pre-wrap text-zinc-700 dark:text-zinc-300 leading-relaxed">{txt}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 3. PARALLEL LIFE (TIMELINE SIMULATOR) ==================== */
interface ParallelLifePayload {
  decision: string;
  horizon: string;
  analysis: string;
}

export function ParallelLifeScreen() {
  const { user, myProfile, showToast } = useNexora();
  const myUid = user?.uid || '';
  const { items: scenarios, loading } = useUserVault(myUid, 'parallel_life');
  const [title, setTitle] = useState('');
  const [decision, setDecision] = useState('');
  const [horizon, setHorizon] = useState('2040 (Long-Term)');
  const [liveOutput, setLiveOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const handleSimulate = async () => {
    if (!title.trim() || !decision.trim() || !myUid || busy) return;
    setBusy(true);
    setLiveOutput('');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await streamNexoraAI({
        mode: 'chat',
        prompt: `Simulate an alternate life path ("Parallel Life") for ${myProfile?.displayName || 'a NEXORA user'}.\nPath Name: ${title.trim()}\nDecision / What-If: ${decision.trim()}\nHorizon: ${horizon}\n\nProvide a clear, grounded, non-magical breakdown with:\n1. Year 1 Milestone\n2. Year 5 Milestone\n3. ${horizon} Vision\n4. Key Skills Needed\n5. Honest Tradeoffs & Risks\n6. One concrete step they can test this week.`,
        signal: ctrl.signal,
        onToken: (_d, full) => setLiveOutput(full),
      });
      if (res.text.trim()) {
        await addDoc(collection(db, 'userVault', myUid, 'items'), {
          uid: myUid,
          kind: 'parallel_life',
          title: title.trim().slice(0, 160),
          payloadJson: JSON.stringify({
            decision: decision.trim(),
            horizon,
            analysis: res.text.trim(),
          } satisfies ParallelLifePayload),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setTitle('');
        setDecision('');
        showToast('Parallel Life timeline saved to your vault!', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Simulation failed.', 'error');
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev.slice(-1), id]
    );
  };

  const compared = compareIds
    .map((id) => scenarios.find((s) => s.id === id))
    .filter((s): s is VaultItemDoc => Boolean(s));

  return (
    <div className="max-w-5xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3.5">
        <div>
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Orbit className="w-5 h-5 text-fuchsia-500" /> Simulate an Alternate Life Path
          </h2>
          <p className="text-xs text-zinc-500">
            Explore realistic AI-generated timelines, tradeoffs, and first steps for big life decisions. Saved securely to Firestore.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Path name (e.g. AI Founder in Kathmandu)"
            className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <select
            value={horizon}
            onChange={(e) => setHorizon(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            <option>1 Year</option>
            <option>5 Years</option>
            <option>2040 (Long-Term)</option>
          </select>
        </div>
        <textarea
          rows={2}
          value={decision}
          onChange={(e) => setDecision(e.target.value)}
          placeholder="What if I moved abroad for a master's degree vs. building my startup right now?"
          className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
        />
        <div className="flex justify-end gap-2">
          {busy ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="px-4 py-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5 fill-current" /> Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSimulate}
              disabled={!title.trim() || !decision.trim()}
              className="px-5 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" /> Simulate Timeline
            </button>
          )}
        </div>

        {busy && liveOutput && (
          <div className="rounded-2xl bg-purple-500/5 border border-purple-500/25 p-4 text-sm whitespace-pre-wrap leading-relaxed">
            {liveOutput}
          </div>
        )}
      </div>

      {compared.length === 2 && (
        <div className="rounded-3xl bg-gradient-to-br from-purple-950/90 to-pink-950/90 text-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base">Side-by-Side Path Comparison</h3>
            <button type="button" onClick={() => setCompareIds([])} className="text-xs underline text-white/80">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {compared.map((item) => {
              const p = JSON.parse(item.payloadJson) as ParallelLifePayload;
              return (
                <div key={item.id} className="rounded-2xl bg-white/10 p-4 space-y-2 max-h-[360px] overflow-y-auto">
                  <p className="font-display font-bold text-sm">{item.title} ({p.horizon})</p>
                  <p className="text-xs text-white/85 whitespace-pre-wrap leading-relaxed">{p.analysis}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-purple-500" /></div>
      ) : scenarios.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-sm text-zinc-500">
          No simulated timelines yet. Create two paths above to compare them side by side!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {scenarios.map((s) => {
            const p = JSON.parse(s.payloadJson) as ParallelLifePayload;
            const picked = compareIds.includes(s.id);
            return (
              <div key={s.id} className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-base">{s.title}</h3>
                    <p className="text-[11px] text-purple-600 dark:text-purple-400 font-semibold">{p.horizon}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleCompare(s.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                        picked ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900'
                      }`}
                    >
                      {picked ? 'Comparing' : 'Compare'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'userVault', myUid, 'items', s.id))}
                      aria-label="Delete path"
                      className="p-1.5 text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-xs italic text-zinc-500">&ldquo;{p.decision}&rdquo;</p>
                <p className="text-xs sm:text-sm whitespace-pre-wrap text-zinc-800 dark:text-zinc-200 max-h-60 overflow-y-auto leading-relaxed">
                  {p.analysis}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ==================== 4. DUAL CREATOR STUDIO ==================== */
export function DualCreatorStudioScreen() {
  const { user, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [leftUrl, setLeftUrl] = useState<string>('');
  const [rightUrl, setRightUrl] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);
  const [compositeUrl, setCompositeUrl] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [publishing, setPublishing] = useState(false);
  const camRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (camRef.current) {
          camRef.current.srcObject = stream;
          camRef.current.play().catch(() => {});
        }
      }, 80);
    } catch {
      showToast('Camera permission denied or unavailable. You can still upload a photo for Panel B!', 'error');
    }
  };

  const snapCamera = () => {
    const v = camRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')?.drawImage(v, 0, 0);
    setRightUrl(c.toDataURL('image/jpeg', 0.9));
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setCameraActive(false);
    showToast('Captured reaction shot!', 'success');
  };

  const loadImg = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  const handleCompose = async () => {
    if (!leftUrl || !rightUrl) {
      showToast('Add both Panel A and Panel B photos first.', 'error');
      return;
    }
    try {
      const [imgA, imgB] = await Promise.all([loadImg(leftUrl), loadImg(rightUrl)]);
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 680;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#0D1021';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const drawCover = (img: HTMLImageElement, dx: number, dy: number, dw: number, dh: number) => {
        const scale = Math.max(dw / img.width, dh / img.height);
        const sw = dw / scale;
        const sh = dh / scale;
        const sx = (img.width - sw) / 2;
        const sy = (img.height - sh) / 2;
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      };
      drawCover(imgA, 16, 16, 516, 610);
      drawCover(imgB, 548, 16, 516, 610);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('NEXORA · Dual Creator Studio', 24, 658);
      setCompositeUrl(canvas.toDataURL('image/jpeg', 0.9));
      showToast('Side-by-side Dual Creator image rendered!', 'success');
    } catch {
      showToast('Unable to merge images. Please pick local uploaded images.', 'error');
    }
  };

  const handlePublish = async () => {
    if (!compositeUrl || !myUid || publishing) return;
    setPublishing(true);
    try {
      const blob = await (await fetch(compositeUrl)).blob();
      const file = new File([blob], `nexora_dual_${Date.now()}.jpg`, { type: 'image/jpeg' });
      const uploaded = await uploadMediaFiles([file]);
      const url = uploaded[0]?.url;
      if (!url) throw new Error('Upload failed.');
      await addDoc(collection(db, 'posts'), {
        authorUid: myUid,
        kind: 'photo',
        caption: caption.trim() || 'Created with NEXORA Dual Creator Studio',
        mediaUrls: [url],
        privacy: 'public',
        isDraft: false,
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        savesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCompositeUrl('');
      setCaption('');
      showToast('Published Dual Creator post to NEXORA feed!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Publish failed.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full space-y-4">
      <div className="rounded-2xl bg-purple-500/10 border border-purple-500/30 px-4 py-2.5 text-xs text-purple-800 dark:text-purple-200">
        Create real side-by-side reaction &amp; duet composites and publish straight to your NEXORA feed. (Simultaneous front + rear single-phone camera recording requires native Android CameraX hardware.)
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm">Panel A — Main Moment</h3>
            <label className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" /> Upload
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setLeftUrl(URL.createObjectURL(f));
                }}
              />
            </label>
          </div>
          <div className="aspect-[4/5] rounded-2xl bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center">
            {leftUrl ? (
              <img src={leftUrl} alt="Panel A" className="w-full h-full object-cover" />
            ) : (
              <span className="text-xs text-zinc-500">Upload a photo for the left panel</span>
            )}
          </div>
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-sm">Panel B — Your Reaction</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={cameraActive ? snapCamera : startCamera}
                className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Camera className="w-3.5 h-3.5" /> {cameraActive ? 'Snap' : 'Camera'}
              </button>
              <label className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold cursor-pointer inline-flex items-center gap-1">
                <Upload className="w-3.5 h-3.5" /> File
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setRightUrl(URL.createObjectURL(f));
                  }}
                />
              </label>
            </div>
          </div>
          <div className="aspect-[4/5] rounded-2xl bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center">
            {cameraActive ? (
              <video ref={camRef} playsInline muted className="w-full h-full object-cover" />
            ) : rightUrl ? (
              <img src={rightUrl} alt="Panel B" className="w-full h-full object-cover" />
            ) : (
              <span className="text-xs text-zinc-500">Use live camera or upload reaction photo</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={handleCompose}
          disabled={!leftUrl || !rightUrl}
          className="px-6 py-3 rounded-2xl nexora-gradient text-white text-xs font-display font-bold disabled:opacity-40"
        >
          Merge Side-by-Side Composite
        </button>
      </div>

      {compositeUrl && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
          <img src={compositeUrl} alt="Merged Dual Creator preview" className="w-full rounded-2xl border border-zinc-200 dark:border-zinc-800" />
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a caption for your Dual Creator post..."
              className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm"
            />
            <button
              type="button"
              disabled={publishing}
              onClick={handlePublish}
              className="px-5 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Publish to Feed
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 5. TIME CAPSULE 2040 (REAL FIRESTORE VAULT) ==================== */
interface TimeCapsuleDoc {
  id: string;
  ownerUid: string;
  recipientUid?: string;
  memberUids: string[];
  title: string;
  message: string;
  mediaUrl?: string;
  mood?: string;
  unlockDate: string;
  unlockAtMs: number;
  createdAt?: unknown;
}

export function TimeCapsule2040Screen() {
  const { user, profilesMap, getFriendUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const friends = getFriendUids(myUid).map((id) => profilesMap[id]).filter(Boolean);
  const [capsules, setCapsules] = useState<TimeCapsuleDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [recipientUid, setRecipientUid] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [unlockDate, setUnlockDate] = useState(() => {
    const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'timeCapsules'), where('memberUids', 'array-contains', myUid), limit(50)),
      (snap) => {
        setCapsules(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TimeCapsuleDoc, 'id'>) }))
            .sort((a, b) => a.unlockAtMs - b.unlockAtMs)
        );
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'timeCapsules');
      }
    );
    return unsub;
  }, [myUid]);

  const handleUploadPhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const files = await uploadMediaFiles([file]);
      if (files[0]?.url) {
        setMediaUrl(files[0].url);
        showToast('Memory photo attached!', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSeal = async () => {
    if (!title.trim() || !message.trim() || !unlockDate || !myUid) return;
    const unlockAtMs = new Date(`${unlockDate}T00:00:00`).getTime();
    try {
      const memberUids = recipientUid ? Array.from(new Set([myUid, recipientUid])) : [myUid];
      await addDoc(collection(db, 'timeCapsules'), {
        ownerUid: myUid,
        ...(recipientUid ? { recipientUid } : {}),
        memberUids,
        title: title.trim().slice(0, 120),
        message: message.trim().slice(0, 3000),
        ...(mediaUrl ? { mediaUrl } : {}),
        unlockDate,
        unlockAtMs,
        createdAt: serverTimestamp(),
      });
      setTitle('');
      setMessage('');
      setMediaUrl('');
      setRecipientUid('');
      showToast(`Time Capsule sealed in Firestore until ${unlockDate}!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to seal capsule.', 'error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3.5">
        <div>
          <h2 className="font-display font-bold text-lg">Seal a Time Capsule 2040</h2>
          <p className="text-xs text-zinc-500">
            Stored securely in Firestore — keep it private for your future self or share it with a mutual friend to unlock together.
          </p>
        </div>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Capsule title (e.g. Letter to my 2040 self)"
          className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Write your memory, prediction, or promise..."
          className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              <Calendar className="w-4 h-4 text-purple-500" />
              <input
                type="date"
                value={unlockDate}
                onChange={(e) => setUnlockDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-white text-xs font-mono"
              />
            </label>
            <select
              value={recipientUid}
              onChange={(e) => setRecipientUid(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs font-medium"
            >
              <option value="">Private (Only Me)</option>
              {friends.map((f) => (
                <option key={f.uid} value={f.uid}>
                  Share with {f.displayName}
                </option>
              ))}
            </select>
            <label className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1">
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              {mediaUrl ? 'Photo Attached' : 'Add Photo'}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadPhoto(e.target.files?.[0])} />
            </label>
          </div>
          <button
            type="button"
            onClick={handleSeal}
            disabled={!title.trim() || !message.trim()}
            className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Lock className="w-4 h-4" /> Seal Capsule
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-purple-500" /></div>
      ) : capsules.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-sm text-zinc-500">
          No sealed capsules yet. Write your first message to the future above.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {capsules.map((c) => {
            const unlocked = Date.now() >= c.unlockAtMs;
            const daysLeft = Math.max(0, Math.ceil((c.unlockAtMs - Date.now()) / (24 * 60 * 60 * 1000)));
            return (
              <div key={c.id} className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className={`text-[11px] font-semibold inline-flex items-center gap-1 ${unlocked ? 'text-emerald-500' : 'text-purple-600 dark:text-purple-400'}`}>
                      {unlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      {unlocked ? 'Unlocked' : `Locked · ${daysLeft}d remaining`}
                    </p>
                    <h3 className="font-display font-bold text-base mt-0.5">{c.title}</h3>
                    <p className="text-[11px] text-zinc-500">
                      Unlocks {c.unlockDate}
                      {c.recipientUid ? ` · Shared with ${profilesMap[c.recipientUid]?.displayName || 'Friend'}` : ' · Private'}
                    </p>
                  </div>
                  {c.ownerUid === myUid && (
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'timeCapsules', c.id))}
                      aria-label="Delete capsule"
                      className="p-1.5 text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {unlocked ? (
                  <div className="space-y-2.5 pt-1">
                    {c.mediaUrl && isSafeUrl(c.mediaUrl) && (
                      <img src={c.mediaUrl} alt={c.title} loading="lazy" className="w-full h-40 object-cover rounded-2xl" />
                    )}
                    <p className="text-sm whitespace-pre-wrap text-zinc-800 dark:text-zinc-200 leading-relaxed">{c.message}</p>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-4 text-center text-xs text-zinc-500">
                    Sealed message hidden until <span className="font-mono font-semibold">{c.unlockDate}</span>.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ==================== 6. FOOTBALL INTELLIGENCE ==================== */
const FOOTBALL_LEAGUES = [
  { id: 'eng.1', label: 'Premier League' },
  { id: 'esp.1', label: 'La Liga' },
  { id: 'ita.1', label: 'Serie A' },
  { id: 'ger.1', label: 'Bundesliga' },
  { id: 'uefa.champions', label: 'Champions League' },
];

export function FootballIntelligenceScreen() {
  const { showToast } = useNexora();
  const [league, setLeague] = useState('eng.1');
  const [matches, setMatches] = useState<SportsMatch[]>([]);
  const [rows, setRows] = useState<SportsStandingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [briefing, setBriefing] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const loadAll = async (lg: string) => {
    setLoading(true);
    setError(null);
    try {
      const [sb, st] = await Promise.all([fetchSportsScoreboard('football', lg), fetchSportsStandings(lg)]);
      setMatches(sb.matches || []);
      setRows(st.rows || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load official football feeds.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(league);
    setBriefing('');
  }, [league]);

  const handleAiBriefing = async () => {
    if (aiBusy) return;
    setAiBusy(true);
    setBriefing('');
    const top5 = rows
      .slice(0, 6)
      .map((r) => `${r.rank}. ${r.team} (${r.points} pts, W:${r.wins} D:${r.draws} L:${r.losses}, GD:${r.diff})`)
      .join('\n');
    const fixtures = matches
      .slice(0, 6)
      .map((m) => `${m.home.name} vs ${m.away.name} (${m.statusDetail})`)
      .join('\n');
    try {
      await streamNexoraAI({
        mode: 'chat',
        prompt: `Provide a sharp, tactical Football Intelligence briefing strictly grounded in these official live ESPN figures (never invent stats):\n\nLeague: ${FOOTBALL_LEAGUES.find((l) => l.id === league)?.label}\nTop Table:\n${top5 || 'Standings unavailable'}\nCurrent/Upcoming Fixtures:\n${fixtures || 'No fixtures listed'}\n\nGive: 1) Title Race Snapshot, 2) Key Match to Watch, 3) Goal-Differential Insight.`,
        onToken: (_d, full) => setBriefing(full),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Briefing failed.', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {FOOTBALL_LEAGUES.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLeague(l.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
                league === l.id ? 'nexora-gradient text-white' : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleAiBriefing}
            disabled={aiBusy || loading}
            className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            AI Tactical Briefing
          </button>
          <button
            type="button"
            onClick={() => loadAll(league)}
            className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900"
            aria-label="Refresh football data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {briefing && (
        <div className="rounded-3xl bg-purple-500/10 border border-purple-500/30 p-5 text-sm whitespace-pre-wrap leading-relaxed">
          {briefing}
        </div>
      )}

      {error ? (
        <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 text-xs text-red-600 dark:text-red-300 flex items-center justify-between">
          <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" /> {error}</span>
          <button type="button" onClick={() => loadAll(league)} className="font-bold underline">Retry</button>
        </div>
      ) : loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-purple-500" /></div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-3 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 overflow-x-auto">
            <h3 className="font-display font-bold text-sm mb-3 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" /> Official Standings (ESPN)
            </h3>
            {rows.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">Standings unavailable for this competition right now.</p>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2">Club</th>
                    <th className="py-2 text-center">P</th>
                    <th className="py-2 text-center">W</th>
                    <th className="py-2 text-center">D</th>
                    <th className="py-2 text-center">L</th>
                    <th className="py-2 text-center">GD</th>
                    <th className="py-2 text-right font-bold">PTS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {rows.slice(0, 12).map((r) => (
                    <tr key={r.team}>
                      <td className="py-2 pr-2 font-mono text-zinc-500">{r.rank}</td>
                      <td className="py-2 flex items-center gap-2 font-semibold">
                        {r.logo && <img src={r.logo} alt="" loading="lazy" className="w-4 h-4 object-contain" />}
                        <span className="truncate">{r.team}</span>
                      </td>
                      <td className="py-2 text-center font-mono">{r.played}</td>
                      <td className="py-2 text-center font-mono">{r.wins}</td>
                      <td className="py-2 text-center font-mono">{r.draws}</td>
                      <td className="py-2 text-center font-mono">{r.losses}</td>
                      <td className="py-2 text-center font-mono">{r.diff}</td>
                      <td className="py-2 text-right font-mono font-bold text-purple-600 dark:text-purple-400">{r.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5">
            <h3 className="font-display font-bold text-sm">Fixtures &amp; Results</h3>
            {matches.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No current fixtures returned by ESPN.</p>
            ) : (
              matches.slice(0, 8).map((m) => (
                <div key={m.id} className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold truncate">{m.home.name}</span>
                    <span className="font-mono font-bold">{m.status === 'pre' ? '—' : m.home.scoreText}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold truncate">{m.away.name}</span>
                    <span className="font-mono font-bold">{m.status === 'pre' ? '—' : m.away.scoreText}</span>
                  </div>
                  <p className="text-[10px] text-zinc-400 pt-0.5">{m.statusDetail}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 7. NEXORA FUTURE ACADEMY (FIRESTORE XP & LESSONS) ==================== */
interface AcademyLessonPayload {
  level: string;
  content: string;
  xp: number;
  completed: boolean;
}

export function FutureAcademyProScreen() {
  const { user, showToast } = useNexora();
  const myUid = user?.uid || '';
  const { items: lessons, loading } = useUserVault(myUid, 'academy_lesson');
  const [topic, setTopic] = useState('');
  const [level, setLevel] = useState('Beginner');
  const [streamingText, setStreamingText] = useState('');
  const [busy, setBusy] = useState(false);

  const totalXp = lessons.reduce((acc, l) => {
    try {
      const p = JSON.parse(l.payloadJson) as AcademyLessonPayload;
      return acc + (p.completed ? p.xp : 0);
    } catch {
      return acc;
    }
  }, 0);
  const academyLevel = Math.floor(totalXp / 100) + 1;

  const handleGenerate = async (customTopic?: string) => {
    const clean = (customTopic ?? topic).trim();
    if (!clean || !myUid || busy) return;
    setBusy(true);
    setStreamingText('');
    try {
      const res = await streamNexoraAI({
        mode: 'chat',
        prompt: `Create a crisp, practical ${level} micro-lesson about "${clean}" for NEXORA Future Academy.\nInclude:\n1. Core Concept (2-3 plain sentences)\n2. 3 Key Takeaways\n3. Real-World Example\n4. 2 Quick Self-Check Questions with short answers at the bottom.`,
        onToken: (_d, full) => setStreamingText(full),
      });
      await addDoc(collection(db, 'userVault', myUid, 'items'), {
        uid: myUid,
        kind: 'academy_lesson',
        title: clean.slice(0, 160),
        payloadJson: JSON.stringify({
          level,
          content: res.text.trim(),
          xp: 50,
          completed: false,
        } satisfies AcademyLessonPayload),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTopic('');
      setStreamingText('');
      showToast('Micro-lesson generated & saved!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lesson generation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleComplete = async (item: VaultItemDoc) => {
    const p = JSON.parse(item.payloadJson) as AcademyLessonPayload;
    await updateDoc(doc(db, 'userVault', myUid, 'items', item.id), {
      payloadJson: JSON.stringify({ ...p, completed: !p.completed }),
      updatedAt: serverTimestamp(),
    });
    if (!p.completed) showToast(`+${p.xp} XP earned!`, 'success');
  };

  /* ---- Interactive Timed Learning Challenge ---- */
  const [challengeTopic, setChallengeTopic] = useState('');
  const [challengeBusy, setChallengeBusy] = useState(false);
  const [quizItems, setQuizItems] = useState<Array<{ q: string; opts: string[]; ans: number }>>([]);
  const [quizPicked, setQuizPicked] = useState<Record<number, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0 || quizSubmitted) return;
    const t = window.setTimeout(() => {
      if (secondsLeft <= 1) {
        setSecondsLeft(0);
        setQuizSubmitted(true);
      } else {
        setSecondsLeft((s) => s - 1);
      }
    }, 1000);
    return () => window.clearTimeout(t);
  }, [secondsLeft, quizSubmitted]);

  const startTimedChallenge = async () => {
    const t = (challengeTopic.trim() || topic.trim() || 'Science & Tech').slice(0, 80);
    if (challengeBusy) return;
    setChallengeBusy(true);
    setQuizItems([]);
    setQuizPicked({});
    setQuizSubmitted(false);
    try {
      const res = await streamNexoraAI({
        mode: 'chat',
        prompt: `Create a 4-question multiple-choice learning challenge on "${t}" (${level} level).
Reply ONLY with valid JSON array: [{"q":"question","opts":["a","b","c","d"],"ans":0}]`,
        onToken: () => {},
      });
      const match = res.text.match(/\[[\s\S]*\]/);
      if (match) {
        const parsed = JSON.parse(match[0]) as Array<{ q: string; opts: string[]; ans: number }>;
        if (Array.isArray(parsed) && parsed.length > 0) {
          setQuizItems(parsed.slice(0, 4));
          setSecondsLeft(45);
          showToast('45-second Learning Challenge started!', 'info');
        }
      } else {
        showToast('Could not parse quiz questions—please retry.', 'error');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start challenge.', 'error');
    } finally {
      setChallengeBusy(false);
    }
  };

  const challengeScore = quizItems.filter((q, idx) => quizPicked[idx] === q.ans).length;

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-gradient-to-br from-purple-700 via-indigo-600 to-pink-600 text-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display font-extrabold text-xl">NEXORA Future Academy</h2>
            <p className="text-xs text-white/80">Streaming AI micro-courses, interactive learning challenges &amp; Firestore XP.</p>
          </div>
        </div>
        <div className="flex items-center gap-3 bg-white/15 rounded-2xl px-4 py-2 text-xs">
          <Award className="w-4 h-4 text-amber-300" />
          <span className="font-display font-bold">Level {academyLevel}</span>
          <span className="font-mono text-white/80">{totalXp} XP</span>
        </div>
      </div>

      {/* Interactive Learning Challenge */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base">Interactive Learning Challenge (45s Sprint)</h3>
            <p className="text-xs text-zinc-500">Test your speed and accuracy with ChatGPT-generated timed quizzes.</p>
          </div>
          {quizItems.length > 0 && (
            <span className={`font-mono text-xs font-bold ${secondsLeft <= 10 && !quizSubmitted ? 'text-red-500' : 'text-purple-600 dark:text-purple-400'}`}>
              {quizSubmitted ? `Score: ${challengeScore}/${quizItems.length}` : `${secondsLeft}s left`}
            </span>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={challengeTopic}
            onChange={(e) => setChallengeTopic(e.target.value)}
            placeholder="Challenge topic (e.g. World Geography, React Hooks, Physics)..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs"
          />
          <button
            type="button"
            onClick={startTimedChallenge}
            disabled={challengeBusy}
            className="min-h-[40px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {challengeBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Start 45s Quiz Challenge
          </button>
        </div>

        {quizItems.length > 0 && (
          <div className="space-y-3 pt-1">
            {quizItems.map((item, qi) => (
              <div key={qi} className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-3.5 space-y-2">
                <p className="text-xs font-semibold">
                  {qi + 1}. {item.q}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {(item.opts || []).map((opt, oi) => {
                    const picked = quizPicked[qi] === oi;
                    const right = item.ans === oi;
                    let cls = 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131622]';
                    if (quizSubmitted) {
                      if (right) cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
                      else if (picked) cls = 'border-red-500 bg-red-500/15 text-red-600';
                    } else if (picked) {
                      cls = 'border-purple-600 bg-purple-600/10 text-purple-700 dark:text-purple-300';
                    }
                    return (
                      <button
                        key={oi}
                        type="button"
                        disabled={quizSubmitted}
                        onClick={() => setQuizPicked((p) => ({ ...p, [qi]: oi }))}
                        className={`px-3 py-2 rounded-xl border text-left text-xs font-medium transition-colors ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {!quizSubmitted && (
              <button
                type="button"
                onClick={() => setQuizSubmitted(true)}
                className="px-4 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold"
              >
                Submit Challenge Answers
              </button>
            )}
          </div>
        )}
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Any topic (e.g. TypeScript Async, Financial Literacy, Nepali History)..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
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
            disabled={busy || !topic.trim()}
            onClick={() => handleGenerate()}
            className="px-5 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Start Lesson
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['Prompt Engineering Basics', 'Personal Finance 101', 'Football Pressing Tactics', 'Cybersecurity Hygiene'].map((s) => (
            <button
              key={s}
              type="button"
              disabled={busy}
              onClick={() => handleGenerate(s)}
              className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-purple-500/15 text-[11px] font-medium"
            >
              {s}
            </button>
          ))}
        </div>
        {busy && streamingText && (
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-4 text-sm whitespace-pre-wrap leading-relaxed">
            {streamingText}
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-purple-500" /></div>
      ) : lessons.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-sm text-zinc-500">
          No saved micro-lessons yet. Pick a topic above to earn your first 50 XP!
        </div>
      ) : (
        <div className="space-y-4">
          {lessons.map((l) => {
            const p = JSON.parse(l.payloadJson) as AcademyLessonPayload;
            return (
              <div key={l.id} className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-base">{l.title}</h3>
                    <p className="text-xs text-zinc-500">{p.level} · {p.xp} XP</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(p.content).catch(() => {});
                        showToast('Lesson copied!', 'info');
                      }}
                      className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-500"
                      aria-label="Copy lesson"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleComplete(l)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 ${
                        p.completed ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'nexora-gradient text-white'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {p.completed ? 'Completed' : 'Mark Complete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'userVault', myUid, 'items', l.id))}
                      aria-label="Delete lesson"
                      className="p-1.5 text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-sm whitespace-pre-wrap text-zinc-800 dark:text-zinc-200 leading-relaxed">{p.content}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ==================== 8. MEMORY GALAXY (INTERACTIVE 3D-PROJECTED CONSTELLATION) ==================== */
interface StarMemory {
  id: string;
  kind: 'post' | 'story' | 'capsule';
  title: string;
  dateMs: number;
  mediaUrl?: string;
  locked?: boolean;
}

export function MemoryGalaxyScreen() {
  const { user } = useNexora();
  const myUid = user?.uid || '';
  const [stars, setStars] = useState<StarMemory[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'post' | 'story' | 'capsule'>('all');
  const [search, setSearch] = useState('');
  const [angle, setAngle] = useState(25);
  const [selected, setSelected] = useState<StarMemory | null>(null);

  useEffect(() => {
    if (!myUid) return;
    let postsArr: StarMemory[] = [];
    let storiesArr: StarMemory[] = [];
    let capsArr: StarMemory[] = [];
    const sync = () => {
      setStars([...postsArr, ...storiesArr, ...capsArr].sort((a, b) => b.dateMs - a.dateMs));
      setLoading(false);
    };
    const u1 = onSnapshot(
      query(collection(db, 'posts'), where('authorUid', '==', myUid), limit(40)),
      (snap) => {
        postsArr = snap.docs.map((d) => {
          const p = d.data() as Omit<PostDoc, 'id'>;
          return {
            id: `p_${d.id}`,
            kind: 'post',
            title: p.caption || `${p.kind} post`,
            dateMs: getMs(p.createdAt) || Date.now(),
            mediaUrl: p.mediaUrls?.[0],
          };
        });
        sync();
      },
      () => sync()
    );
    const u2 = onSnapshot(
      query(collection(db, 'stories'), where('authorUid', '==', myUid), limit(25)),
      (snap) => {
        storiesArr = snap.docs.map((d) => {
          const s = d.data() as Omit<StoryDoc, 'id'>;
          return {
            id: `s_${d.id}`,
            kind: 'story',
            title: s.text || s.highlightTitle || '24h Story',
            dateMs: getMs(s.createdAt) || Date.now(),
            mediaUrl: s.mediaUrl,
          };
        });
        sync();
      },
      () => sync()
    );
    const u3 = onSnapshot(
      query(collection(db, 'timeCapsules'), where('memberUids', 'array-contains', myUid), limit(25)),
      (snap) => {
        capsArr = snap.docs.map((d) => {
          const c = d.data() as Omit<TimeCapsuleDoc, 'id'>;
          const locked = Date.now() < c.unlockAtMs;
          return {
            id: `c_${d.id}`,
            kind: 'capsule',
            title: c.title,
            dateMs: c.unlockAtMs,
            mediaUrl: locked ? undefined : c.mediaUrl,
            locked,
          };
        });
        sync();
      },
      () => sync()
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [myUid]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stars.filter((s) => {
      if (filter !== 'all' && s.kind !== filter) return false;
      if (q && !s.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [stars, filter, search]);

  const rad = (angle * Math.PI) / 180;
  const projected = visible.slice(0, 36).map((s, idx) => {
    const ring = 70 + (idx % 4) * 52;
    const baseTheta = idx * 0.95 + rad;
    const x3d = Math.cos(baseTheta) * ring;
    const z3d = Math.sin(baseTheta) * ring;
    const y3d = ((idx % 5) - 2) * 32;
    const depth = (z3d + 260) / 520; // 0..1
    return {
      star: s,
      cx: 360 + x3d * (0.75 + depth * 0.45),
      cy: 195 + y3d * 0.8 + z3d * 0.25,
      r: 6 + depth * 9,
      depth,
    };
  });

  const colorFor = (k: StarMemory['kind']) =>
    k === 'post' ? '#A855F7' : k === 'story' ? '#EC4899' : '#F59E0B';

  return (
    <div className="max-w-5xl mx-auto w-full space-y-4">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Images className="w-5 h-5 text-fuchsia-500" /> Memory Galaxy
          </h2>
          <p className="text-xs text-zinc-500">
            Interactive orbital constellation of your real posts, stories, and Time Capsules ({stars.length} total).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search memories..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs"
            />
          </div>
          {(['all', 'post', 'story', 'capsule'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold capitalize ${
                filter === k ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900'
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-purple-500" /></div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-sm text-zinc-500">
          Your Memory Galaxy is waiting for stars! Publish a post, share a story, or seal a Time Capsule to light it up.
        </div>
      ) : (
        <div className="rounded-3xl bg-[#090B1A] border border-zinc-800 p-4 space-y-3">
          <svg viewBox="0 0 720 390" className="w-full h-auto rounded-2xl bg-radial from-[#221147] via-[#0F1029] to-[#070812]">
            {[70, 122, 174, 226].map((rx) => (
              <ellipse
                key={rx}
                cx="360"
                cy="195"
                rx={rx}
                ry={rx * 0.34}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeDasharray="3 5"
              />
            ))}
            {/* Constellation lines between chronological neighbors */}
            {projected.slice(1).map((p, i) => (
              <line
                key={p.star.id + '_line'}
                x1={projected[i].cx}
                y1={projected[i].cy}
                x2={p.cx}
                y2={p.cy}
                stroke="rgba(168,85,247,0.22)"
                strokeWidth="1"
              />
            ))}
            {/* Core sun */}
            <circle cx="360" cy="195" r="18" fill="url(#nexCore)" />
            <defs>
              <radialGradient id="nexCore">
                <stop offset="0%" stopColor="#fff" />
                <stop offset="50%" stopColor="#EC4899" />
                <stop offset="100%" stopColor="#7C3AED" stopOpacity="0" />
              </radialGradient>
            </defs>
            {projected
              .slice()
              .sort((a, b) => a.depth - b.depth)
              .map(({ star, cx, cy, r }) => (
                <g key={star.id} className="cursor-pointer" onClick={() => setSelected(star)}>
                  <circle cx={cx} cy={cy} r={r + 5} fill={colorFor(star.kind)} opacity="0.2" />
                  <circle cx={cx} cy={cy} r={r} fill={colorFor(star.kind)} stroke="#fff" strokeWidth={selected?.id === star.id ? 2.5 : 1} />
                </g>
              ))}
          </svg>
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-zinc-400">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-purple-500" /> Posts</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-pink-500" /> Stories</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Capsules</span>
            </div>
            <label className="flex items-center gap-2">
              <RotateCcw className="w-3.5 h-3.5" /> Orbit:
              <input
                type="range"
                min={0}
                max={360}
                value={angle}
                onChange={(e) => setAngle(Number(e.target.value))}
                className="w-32 accent-purple-500"
              />
            </label>
          </div>
        </div>
      )}

      {selected && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-purple-500/40 p-5 flex flex-col sm:flex-row items-start gap-4">
          {selected.mediaUrl && isSafeUrl(selected.mediaUrl) && (
            <img src={selected.mediaUrl} alt="" className="w-full sm:w-36 h-36 rounded-2xl object-cover shrink-0" />
          )}
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase text-purple-600 dark:text-purple-400">
                {selected.kind} · {new Date(selected.dateMs).toLocaleDateString()}
              </span>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close detail" className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm font-medium whitespace-pre-wrap">{selected.locked ? '🔒 Sealed Time Capsule (hidden until unlock date)' : selected.title}</p>
          </div>
        </div>
      )}
    </div>
  );
}
