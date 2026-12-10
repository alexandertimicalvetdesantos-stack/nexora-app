import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Download,
  Type,
  Copy,
  Users,
  Trophy,
  Plus,
  Loader2,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Check,
  Wand2,
} from 'lucide-react';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db, formatRelativeTime, handleFirestoreError, isSafeUrl, OperationType } from '../../lib/firebase';
import { callNexoraChatGpt, uploadMediaFiles } from '../../lib/api';
import { useNexora } from '../../context/NexoraContext';
import { Avatar, VerifiedBadge } from '../Avatar';

export type Creator40Tab = 'poster_thumb' | 'fonts' | 'collabs' | 'contests';

interface ContestRoomDoc {
  id: string;
  kind: string;
  title: string;
  subtitle?: string;
  topic?: string;
  hostUid: string;
  privacy: 'public' | 'friends';
  memberUids: string[];
  updatedAt?: unknown;
}

interface ContestEntryDoc {
  id: string;
  authorUid: string;
  text: string;
  kind?: string;
  branch?: string;
  mediaUrl?: string;
  createdAt?: unknown;
}

function getMs(ts: unknown): number {
  return (ts as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
}

/* ---------- Unicode Custom Font Engine ---------- */
function mapChars(input: string, upperStart: number, lowerStart: number, digitStart?: number): string {
  let out = '';
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      out += String.fromCodePoint(upperStart + (code - 65));
    } else if (code >= 97 && code <= 122) {
      out += String.fromCodePoint(lowerStart + (code - 97));
    } else if (digitStart !== undefined && code >= 48 && code <= 57) {
      out += String.fromCodePoint(digitStart + (code - 48));
    } else {
      out += ch;
    }
  }
  return out;
}

function toCircled(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      out += String.fromCodePoint(0x24b6 + (code - 65));
    } else if (code >= 97 && code <= 122) {
      out += String.fromCodePoint(0x24d0 + (code - 97));
    } else if (code >= 49 && code <= 57) {
      out += String.fromCodePoint(0x2460 + (code - 49));
    } else if (code === 48) {
      out += '\u24ea';
    } else {
      out += ch;
    }
  }
  return out;
}

const FONT_STYLES = [
  { id: 'bold_serif', label: 'Bold Serif', fn: (s: string) => mapChars(s, 0x1d400, 0x1d41a, 0x1d7ce) },
  { id: 'bold_sans', label: 'Modern Sans Bold', fn: (s: string) => mapChars(s, 0x1d5d4, 0x1d5ee, 0x1d7ec) },
  { id: 'italic_script', label: 'Script Flow', fn: (s: string) => mapChars(s, 0x1d4d0, 0x1d4ea) },
  { id: 'bold_italic', label: 'Editorial Italic', fn: (s: string) => mapChars(s, 0x1d468, 0x1d482) },
  { id: 'mono', label: 'Tech Monospace', fn: (s: string) => mapChars(s, 0x1d670, 0x1d68a, 0x1d7f6) },
  { id: 'double', label: 'Double-Struck', fn: (s: string) => mapChars(s, 0x1d538, 0x1d552, 0x1d7d8) },
  { id: 'circled', label: 'Circled Badges', fn: toCircled },
  { id: 'wide', label: 'Wide Aesthetic', fn: (s: string) => s.split('').join(' ').trim() },
];

const POSTER_THEMES = [
  { id: 'nexora', label: 'NEXORA Signature', c1: '#7C3AED', c2: '#EC4899', c3: '#F97316', ink: '#FFFFFF' },
  { id: 'midnight', label: 'Midnight Neon', c1: '#0F172A', c2: '#4338CA', c3: '#06B6D4', ink: '#FFFFFF' },
  { id: 'sunset', label: 'Himalayan Sunset', c1: '#BE123C', c2: '#EA580C', c3: '#F59E0B', ink: '#FFFFFF' },
  { id: 'aurora', label: 'Aurora Emerald', c1: '#064E3B', c2: '#0D9488', c3: '#38BDF8', ink: '#FFFFFF' },
  { id: 'clean', label: 'Editorial Clean', c1: '#F8FAFC', c2: '#F3E8FF', c3: '#FCE7F3', ink: '#18181B' },
] as const;

export function CreatorStudio40Suite({
  initialTab = 'poster_thumb',
  onOpenProfile,
  onStartChat,
}: {
  initialTab?: Creator40Tab;
  onOpenProfile?: (uid: string) => void;
  onStartChat?: (uid: string) => void;
}) {
  const { user, myProfile, profilesList, profilesMap, onlineUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [tab, setTab] = useState<Creator40Tab>(initialTab);

  /* ---- 1. AI Poster & Thumbnail Studio ---- */
  const [aspect, setAspect] = useState<'poster' | 'thumbnail'>('poster');
  const [topicSeed, setTopicSeed] = useState('');
  const [headline, setHeadline] = useState('NEXORA Creator Summit');
  const [subtext, setSubtext] = useState('Connect. Create. Share. Discover.');
  const [badgeText, setBadgeText] = useState('LIVE FEATURE');
  const [themeId, setThemeId] = useState<string>('nexora');
  const [showWatermark, setShowWatermark] = useState(true);
  const [aiPosterBusy, setAiPosterBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedTheme = useMemo(
    () => POSTER_THEMES.find((t) => t.id === themeId) || POSTER_THEMES[0],
    [themeId]
  );

  useEffect(() => {
    if (tab !== 'poster_thumb') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = aspect === 'poster' ? 900 : 1280;
    const height = aspect === 'poster' ? 900 : 720;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, selectedTheme.c1);
    grad.addColorStop(0.55, selectedTheme.c2);
    grad.addColorStop(1, selectedTheme.c3);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle geometric orb accents
    ctx.save();
    ctx.globalAlpha = selectedTheme.id === 'clean' ? 0.14 : 0.18;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(width * 0.86, height * 0.18, width * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(width * 0.14, height * 0.85, width * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Badge
    const padX = Math.round(width * 0.08);
    const badge = badgeText.trim().toUpperCase();
    if (badge) {
      ctx.save();
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      const bw = ctx.measureText(badge).width + 36;
      const by = Math.round(height * 0.14);
      ctx.fillStyle = selectedTheme.id === 'clean' ? '#7C3AED' : 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.roundRect(padX, by, bw, 44, 14);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, padX + 18, by + 23);
      ctx.restore();
    }

    // Wrapped Headline
    ctx.save();
    ctx.fillStyle = selectedTheme.ink;
    const hSize = aspect === 'poster' ? 68 : 64;
    ctx.font = `800 ${hSize}px system-ui, -apple-system, sans-serif`;
    ctx.textBaseline = 'top';
    const maxLineW = width - padX * 2;
    const words = (headline || 'Untitled').split(/\s+/);
    const lines: string[] = [];
    let curr = '';
    for (const w of words) {
      const test = curr ? `${curr} ${w}` : w;
      if (ctx.measureText(test).width > maxLineW && curr) {
        lines.push(curr);
        curr = w;
      } else {
        curr = test;
      }
    }
    if (curr) lines.push(curr);
    let yCursor = Math.round(height * 0.31);
    for (const line of lines.slice(0, 4)) {
      ctx.fillText(line, padX, yCursor);
      yCursor += hSize * 1.16;
    }

    // Subtitle
    ctx.globalAlpha = 0.88;
    ctx.font = '500 30px system-ui, -apple-system, sans-serif';
    const subWords = (subtext || '').split(/\s+/);
    const subLines: string[] = [];
    let sc = '';
    for (const w of subWords) {
      const t = sc ? `${sc} ${w}` : w;
      if (ctx.measureText(t).width > maxLineW && sc) {
        subLines.push(sc);
        sc = w;
      } else {
        sc = t;
      }
    }
    if (sc) subLines.push(sc);
    yCursor += 18;
    for (const sl of subLines.slice(0, 3)) {
      ctx.fillText(sl, padX, yCursor);
      yCursor += 40;
    }
    ctx.restore();

    // Footer creator & NEXORA credit
    ctx.save();
    ctx.fillStyle = selectedTheme.ink;
    ctx.globalAlpha = 0.78;
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    const creatorLabel = myProfile?.displayName ? `By ${myProfile.displayName}` : 'NEXORA Studio';
    ctx.fillText(showWatermark ? `${creatorLabel}  ·  NEXORA` : creatorLabel, padX, height - Math.round(height * 0.1));
    ctx.restore();
  }, [tab, aspect, headline, subtext, badgeText, selectedTheme, showWatermark, myProfile?.displayName]);

  const handleGeneratePosterCopy = async () => {
    const q = topicSeed.trim() || headline.trim();
    if (!q || aiPosterBusy) return;
    setAiPosterBusy(true);
    try {
      const prompt = `Generate punchy graphic design copy for a ${aspect === 'poster' ? '1:1 social poster' : '16:9 video thumbnail'} about "${q}".
Reply ONLY with valid JSON: {"badge":"2-word tag","headline":"3 to 6 punchy words","subtitle":"short engaging tagline max 12 words"}`;
      const res = await callNexoraChatGpt({ mode: 'write', prompt });
      const match = res.text.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]) as { badge?: string; headline?: string; subtitle?: string };
        if (parsed.badge) setBadgeText(parsed.badge.slice(0, 24));
        if (parsed.headline) setHeadline(parsed.headline.slice(0, 80));
        if (parsed.subtitle) setSubtext(parsed.subtitle.slice(0, 120));
        showToast('ChatGPT updated your poster & thumbnail copy!', 'success');
      } else {
        setHeadline(res.text.slice(0, 70));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate poster copy.', 'error');
    } finally {
      setAiPosterBusy(false);
    }
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexora-${aspect}-${Date.now()}.png`;
    a.click();
    showToast(`${aspect === 'poster' ? 'Poster' : 'Thumbnail'} exported as PNG!`, 'success');
  };

  /* ---- 2. Custom Font Studio ---- */
  const [fontInput, setFontInput] = useState('NEXORA Creator 2026');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyFontText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    showToast('Styled typography copied!', 'success');
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  /* ---- 3. Creator Collaboration Finder ---- */
  const [collabFilter, setCollabFilter] = useState('');
  const collaborators = useMemo(() => {
    const term = collabFilter.trim().toLowerCase();
    return profilesList
      .filter((p) => p.uid !== myUid)
      .filter((p) => {
        if (!term) return true;
        return (
          p.displayName.toLowerCase().includes(term) ||
          p.username.toLowerCase().includes(term) ||
          (p.bio || '').toLowerCase().includes(term) ||
          (p.location || '').toLowerCase().includes(term) ||
          (p.interests || []).some((i) => i.toLowerCase().includes(term))
        );
      })
      .slice(0, 30);
  }, [profilesList, myUid, collabFilter]);

  /* ---- 4. Creative Contest Platform ---- */
  const [contests, setContests] = useState<ContestRoomDoc[]>([]);
  const [contestsLoading, setContestsLoading] = useState(true);
  const [selectedContestId, setSelectedContestId] = useState<string | null>(null);
  const [contestTitle, setContestTitle] = useState('');
  const [contestPrompt, setContestPrompt] = useState('');
  const [creatingContest, setCreatingContest] = useState(false);

  const [entries, setEntries] = useState<ContestEntryDoc[]>([]);
  const [entryText, setEntryText] = useState('');
  const [entryFile, setEntryFile] = useState<File | null>(null);
  const [submittingEntry, setSubmittingEntry] = useState(false);

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'universeRooms'), where('privacy', '==', 'public'), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ContestRoomDoc, 'id'>) }))
          .filter((r) => r.kind === 'creative_contest')
          .sort((a, b) => getMs(b.updatedAt) - getMs(a.updatedAt));
        setContests(list);
        setContestsLoading(false);
      },
      (err) => {
        setContestsLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'universeRooms');
      }
    );
    return unsub;
  }, [myUid]);

  useEffect(() => {
    if (!selectedContestId) {
      setEntries([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'universeRooms', selectedContestId, 'entries'), limit(120)),
      (snap) => {
        setEntries(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ContestEntryDoc, 'id'>) }))
            .sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `universeRooms/${selectedContestId}/entries`)
    );
    return unsub;
  }, [selectedContestId]);

  const activeContest = contests.find((c) => c.id === selectedContestId) || contests[0] || null;
  useEffect(() => {
    if (!selectedContestId && contests[0]?.id) {
      setSelectedContestId(contests[0].id);
    }
  }, [contests, selectedContestId]);

  const submissions = entries.filter((e) => e.kind !== 'vote');
  const votesBySubmission = useMemo(() => {
    const counts = new Map<string, Set<string>>();
    for (const v of entries) {
      if (v.kind === 'vote' && v.branch) {
        const s = counts.get(v.branch) || new Set<string>();
        s.add(v.authorUid);
        counts.set(v.branch, s);
      }
    }
    return counts;
  }, [entries]);

  const handleCreateContest = async () => {
    if (!myUid || contestTitle.trim().length < 2 || creatingContest) return;
    setCreatingContest(true);
    try {
      const ref = await addDoc(collection(db, 'universeRooms'), {
        kind: 'creative_contest',
        title: contestTitle.trim().slice(0, 120),
        subtitle: contestPrompt.trim().slice(0, 240) || 'Community creative challenge — top voted entry wins!',
        topic: 'Creative Contest',
        hostUid: myUid,
        privacy: 'public',
        memberUids: [myUid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setContestTitle('');
      setContestPrompt('');
      setSelectedContestId(ref.id);
      showToast('Creative Contest launched!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to launch contest.', 'error');
    } finally {
      setCreatingContest(false);
    }
  };

  const handleSubmitEntry = async () => {
    if (!myUid || !activeContest || (!entryText.trim() && !entryFile) || submittingEntry) return;
    setSubmittingEntry(true);
    try {
      let mediaUrl: string | undefined;
      if (entryFile) {
        const up = await uploadMediaFiles([entryFile]);
        mediaUrl = up?.[0]?.url;
      }
      await addDoc(collection(db, 'universeRooms', activeContest.id, 'entries'), {
        authorUid: myUid,
        text: (entryText.trim() || 'Creative submission').slice(0, 1500),
        kind: 'submission',
        ...(mediaUrl ? { mediaUrl } : {}),
        createdAt: serverTimestamp(),
      });
      setEntryText('');
      setEntryFile(null);
      showToast('Contest entry submitted!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission failed.', 'error');
    } finally {
      setSubmittingEntry(false);
    }
  };

  const handleVoteSubmission = async (subId: string) => {
    if (!myUid || !activeContest) return;
    const voters = votesBySubmission.get(subId);
    if (voters?.has(myUid)) {
      showToast('You already voted for this entry.', 'info');
      return;
    }
    try {
      await addDoc(collection(db, 'universeRooms', activeContest.id, 'entries'), {
        authorUid: myUid,
        text: 'Upvote',
        kind: 'vote',
        branch: subId.slice(0, 40),
        createdAt: serverTimestamp(),
      });
      showToast('Vote recorded!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not vote.', 'error');
    }
  };

  const tabs: Array<{ id: Creator40Tab; label: string; icon: typeof Sparkles }> = [
    { id: 'poster_thumb', label: 'AI Poster & Thumbnail', icon: ImageIcon },
    { id: 'fonts', label: 'Font Studio', icon: Type },
    { id: 'collabs', label: 'Collab Finder', icon: Users },
    { id: 'contests', label: 'Creative Contests', icon: Trophy },
  ];

  return (
    <div className="max-w-5xl mx-auto w-full space-y-5">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-display font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                active
                  ? 'nexora-gradient text-white shadow-sm'
                  : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. AI Poster Maker & AI Thumbnail Studio */}
      {tab === 'poster_thumb' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base">AI Poster &amp; Thumbnail Studio</h2>
              <div className="flex rounded-xl bg-zinc-100 dark:bg-zinc-900 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setAspect('poster')}
                  className={`px-2.5 py-1 rounded-lg ${aspect === 'poster' ? 'bg-white dark:bg-zinc-800 shadow-xs' : 'text-zinc-500'}`}
                >
                  1:1 Poster
                </button>
                <button
                  type="button"
                  onClick={() => setAspect('thumbnail')}
                  className={`px-2.5 py-1 rounded-lg ${aspect === 'thumbnail' ? 'bg-white dark:bg-zinc-800 shadow-xs' : 'text-zinc-500'}`}
                >
                  16:9 Thumb
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-zinc-500">ChatGPT Topic Idea</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={topicSeed}
                  onChange={(e) => setTopicSeed(e.target.value)}
                  placeholder="e.g. Kathmandu Tech Meetup or Travel Vlog Ep 4"
                  className="flex-1 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
                <button
                  type="button"
                  onClick={handleGeneratePosterCopy}
                  disabled={aiPosterBusy}
                  className="min-h-[38px] px-3 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                >
                  {aiPosterBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                  ChatGPT Copy
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <input
                type="text"
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder="Top badge (e.g. NEW RELEASE)"
                className="w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs"
              />
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Main headline"
                className="w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm font-semibold"
              />
              <textarea
                rows={2}
                value={subtext}
                onChange={(e) => setSubtext(e.target.value)}
                placeholder="Subtitle / call to action"
                className="w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-zinc-500">Palette Theme</p>
              <div className="flex flex-wrap gap-1.5">
                {POSTER_THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setThemeId(th.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors ${
                      themeId === th.id
                        ? 'border-purple-600 bg-purple-600/10 text-purple-700 dark:text-purple-300'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    {th.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={showWatermark}
                onChange={(e) => setShowWatermark(e.target.checked)}
                className="accent-purple-600"
              />
              Include NEXORA Creator stamp
            </label>

            <button
              type="button"
              onClick={handleExportPng}
              className="w-full min-h-[44px] rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              Export High-Res PNG
            </button>
          </div>

          <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col items-center justify-center">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[430px] rounded-2xl shadow-lg border border-zinc-200 dark:border-zinc-800 object-contain"
            />
          </div>
        </div>
      )}

      {/* 2. Custom Font Studio */}
      {tab === 'fonts' && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display font-bold text-lg">Custom Font Studio</h2>
            <p className="text-xs text-zinc-500">Transform your bio, post hooks, or titles into stylized Unicode typography ready to copy.</p>
          </div>
          <input
            type="text"
            value={fontInput}
            onChange={(e) => setFontInput(e.target.value)}
            placeholder="Type text to stylize..."
            className="w-full px-4 py-3 rounded-2xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {FONT_STYLES.map((st) => {
              const transformed = st.fn(fontInput || 'NEXORA');
              return (
                <div
                  key={st.id}
                  className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-zinc-500">{st.label}</p>
                    <p className="text-base mt-1 break-all text-zinc-900 dark:text-white">{transformed}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyFontText(st.id, transformed)}
                    className="min-h-[38px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1 shrink-0 hover:bg-white dark:hover:bg-zinc-800"
                  >
                    {copiedId === st.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === st.id ? 'Copied' : 'Copy'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Creator Collaboration Finder */}
      {tab === 'collabs' && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg">Creator Collaboration Finder</h2>
              <p className="text-xs text-zinc-500">Match with real NEXORA creators by city, bio, or shared interests.</p>
            </div>
            <input
              type="text"
              value={collabFilter}
              onChange={(e) => setCollabFilter(e.target.value)}
              placeholder="Filter by interest, city, or name..."
              className="sm:w-64 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          {collaborators.length === 0 ? (
            <p className="text-xs text-zinc-500 py-10 text-center">No matching creators found.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {collaborators.map((c) => (
                <div
                  key={c.uid}
                  className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <Avatar src={c.photoURL} name={c.displayName} size="md" showStatus isOnline={onlineUids.has(c.uid)} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate flex items-center gap-1">
                        {c.displayName} {c.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                      </p>
                      <p className="text-xs text-zinc-500 truncate">
                        @{c.username}{c.location ? ` · ${c.location}` : ''}
                      </p>
                      {c.bio && <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 line-clamp-2">{c.bio}</p>}
                      {c.interests && c.interests.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {c.interests.slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded-lg bg-purple-600/10 text-purple-700 dark:text-purple-300 text-[10px] font-semibold"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {onOpenProfile && (
                      <button
                        type="button"
                        onClick={() => onOpenProfile(c.uid)}
                        className="min-h-[36px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold"
                      >
                        View Profile
                      </button>
                    )}
                    {onStartChat && (
                      <button
                        type="button"
                        onClick={() => onStartChat(c.uid)}
                        className="min-h-[36px] px-3.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Pitch Collab
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Creative Contest Platform */}
      {tab === 'contests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <Trophy className="w-4 h-4 text-orange-500" /> Host a Creative Contest
              </h2>
              <input
                type="text"
                value={contestTitle}
                onChange={(e) => setContestTitle(e.target.value)}
                placeholder="Contest title (e.g. Best Mountain Photography)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm"
              />
              <textarea
                rows={2}
                value={contestPrompt}
                onChange={(e) => setContestPrompt(e.target.value)}
                placeholder="Theme & submission prompt..."
                className="w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs resize-none"
              />
              <button
                type="button"
                onClick={handleCreateContest}
                disabled={creatingContest || contestTitle.trim().length < 2}
                className="w-full min-h-[42px] rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {creatingContest ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Launch Public Contest
              </button>
            </div>

            <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
              <h3 className="text-xs font-display font-bold text-zinc-500 uppercase px-1">
                Active Contests ({contests.length})
              </h3>
              {contestsLoading ? (
                <div className="py-6 flex justify-center"><Loader2 className="w-4 h-4 animate-spin text-purple-500" /></div>
              ) : contests.length === 0 ? (
                <p className="text-xs text-zinc-500 p-3 text-center">No contests yet. Host the first challenge above!</p>
              ) : (
                contests.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedContestId(c.id)}
                    className={`w-full text-left p-3 rounded-2xl border transition-colors ${
                      activeContest?.id === c.id
                        ? 'border-purple-600 bg-purple-600/10'
                        : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                    }`}
                  >
                    <p className="text-sm font-semibold truncate">{c.title}</p>
                    <p className="text-xs text-zinc-500 truncate mt-0.5">{c.subtitle}</p>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
            {!activeContest ? (
              <div className="py-16 text-center text-xs text-zinc-500">
                Select or launch a Creative Contest to submit work and vote.
              </div>
            ) : (
              <>
                <div>
                  <h3 className="font-display font-bold text-lg">{activeContest.title}</h3>
                  <p className="text-xs text-zinc-500 mt-0.5">{activeContest.subtitle}</p>
                </div>

                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-3.5 space-y-2.5">
                  <textarea
                    rows={2}
                    value={entryText}
                    onChange={(e) => setEntryText(e.target.value)}
                    placeholder="Describe your creative entry..."
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-xs resize-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="min-h-[36px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                      <ImageIcon className="w-3.5 h-3.5 text-pink-500" />
                      {entryFile ? entryFile.name.slice(0, 20) : 'Attach Image'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => setEntryFile(e.target.files?.[0] || null)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleSubmitEntry}
                      disabled={submittingEntry || (!entryText.trim() && !entryFile)}
                      className="min-h-[38px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {submittingEntry ? 'Submitting...' : 'Submit Entry'}
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-zinc-500 uppercase">Submissions ({submissions.length})</h4>
                  {submissions.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-6 text-center">No entries submitted yet.</p>
                  ) : (
                    submissions.map((sub) => {
                      const author = profilesMap[sub.authorUid];
                      const votes = votesBySubmission.get(sub.id);
                      const hasVoted = Boolean(votes?.has(myUid));
                      return (
                        <div key={sub.id} className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Avatar src={author?.photoURL} name={author?.displayName} size="xs" />
                              <span className="text-xs font-semibold truncate">{author?.displayName || 'Creator'}</span>
                              <span className="text-[11px] text-zinc-400">{formatRelativeTime(sub.createdAt)}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleVoteSubmission(sub.id)}
                              className={`min-h-[32px] px-2.5 py-1 rounded-xl text-xs font-semibold inline-flex items-center gap-1 ${
                                hasVoted
                                  ? 'bg-pink-500/15 text-pink-600 dark:text-pink-400'
                                  : 'bg-zinc-100 dark:bg-zinc-900 hover:bg-pink-500/10'
                              }`}
                            >
                              <Heart className={`w-3.5 h-3.5 ${hasVoted ? 'fill-pink-500 text-pink-500' : ''}`} />
                              <span className="font-mono tabular-nums">{votes?.size || 0}</span>
                            </button>
                          </div>
                          {sub.mediaUrl && isSafeUrl(sub.mediaUrl) && (
                            <img src={sub.mediaUrl} alt="" className="w-full max-h-60 rounded-xl object-cover" />
                          )}
                          <p className="text-xs text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap">{sub.text}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
