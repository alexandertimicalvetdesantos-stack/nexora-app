import { useEffect, useState } from 'react';
import {
  Search,
  Bell,
  CheckCheck,
  Users,
  Plus,
  Calendar,
  Radio,
  BarChart3,
  Moon,
  Sun,
  Download,
  LogOut,
  Shield,
  Check,
  X,
  Clock,
  Gamepad2,
  Headphones,
  Award,
  Sparkles,
  Orbit,
  ArrowUpRight,
  Lock,
  MailCheck,
  RefreshCw,
  Copy,
  KeyRound,
  ShieldCheck,
  Volume2,
  Database,
  Wifi,
  Loader2,
} from 'lucide-react';
import {
  collection,
  addDoc,
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
  increment,
} from 'firebase/firestore';
import { db, formatAuthError, formatFirestoreError, formatRelativeTime, handleFirestoreError, OperationType } from '../lib/firebase';
import { callNexoraGimini, fetchServerHealth } from '../lib/api';
import { playNexoraSound, type NexoraSoundTone } from '../lib/soundEffects';
import { useNexora } from '../context/NexoraContext';
import { Avatar, VerifiedBadge } from './Avatar';
import { PostCard } from './PostCard';
import { CreatorStudio40Suite } from './universe/CreatorStudio40';
import {
  AiAccessibilityHelperCard,
  DigitalTalentShowPanel,
  MultiplayerMiniGamesPanel,
  MusicDiscoveryChallengePanel,
} from './universe/Nexora40Suites';
import { FOUNDER_INFO, type CommunityDoc, type EventDoc, type PostDoc, type ReportDoc } from '../types';

/* ===================== EXPLORE & SEARCH ===================== */
export function ExploreView({
  onOpenProfile,
  onOpenMusic,
  onSharePostToMessage,
  onOpenUniverse,
}: {
  onOpenProfile: (uid: string) => void;
  onOpenMusic: () => void;
  onSharePostToMessage: (post: PostDoc) => void;
  onOpenUniverse?: () => void;
}) {
  const { profilesList, onlineUids } = useNexora();
  const [qText, setQText] = useState('');
  const [filter, setFilter] = useState<'all' | 'people' | 'posts' | 'hashtags'>('all');
  const [posts, setPosts] = useState<PostDoc[]>([]);

  useEffect(() => {
    const unsub = onSnapshot(
      query(
        collection(db, 'posts'),
        where('isDraft', '==', false),
        where('privacy', '==', 'public'),
        limit(100)
      ),
      (snap) => {
        setPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
    );
    return unsub;
  }, []);

  const term = qText.trim().toLowerCase();
  const matchedUsers = profilesList.filter(
    (p) =>
      !term ||
      p.displayName.toLowerCase().includes(term) ||
      p.username.toLowerCase().includes(term) ||
      (p.location || '').toLowerCase().includes(term)
  );
  const matchedPosts = posts.filter(
    (p) =>
      !term ||
      p.caption.toLowerCase().includes(term) ||
      (p.location || '').toLowerCase().includes(term) ||
      (p.hashtags || []).some((h) => h.toLowerCase().includes(term))
  );

  // Real hashtag frequency computed from actual public posts
  const hashtagCounts = new Map<string, number>();
  for (const p of posts) {
    for (const tag of p.hashtags || []) {
      const k = tag.toLowerCase();
      hashtagCounts.set(k, (hashtagCounts.get(k) || 0) + 1);
    }
  }
  const topHashtags = Array.from(hashtagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15);

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl">Explore & Search</h1>
          <p className="text-xs text-zinc-500">Search real members, public posts, hashtags, and licensed music</p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenUniverse && (
            <button
              type="button"
              onClick={onOpenUniverse}
              className="px-4 py-2 rounded-xl nexora-gradient text-white text-xs font-display font-semibold flex items-center gap-1.5 shadow-sm hover:opacity-95 whitespace-nowrap"
            >
              <Orbit className="w-3.5 h-3.5" /> Open Universe
            </button>
          )}
          <button
            onClick={onOpenMusic}
            className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            Search Music Library
          </button>
        </div>
      </div>

      {onOpenUniverse && (
        <button
          type="button"
          onClick={onOpenUniverse}
          className="group w-full rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 hover:border-purple-500/50 p-4 flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl nexora-gradient text-white flex items-center justify-center shrink-0">
              <Orbit className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="font-display font-bold text-sm truncate">NEXORA UNIVERSE Feature Hub</p>
              <p className="text-xs text-zinc-500 truncate">
                AI Twin, Friendship DNA, Time Capsule, Social Passport, Music Room &amp; more
              </p>
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-purple-500 shrink-0" />
        </button>
      )}

      <div className="relative">
        <Search className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={qText}
          onChange={(e) => setQText(e.target.value)}
          placeholder="Search people, posts, #hashtags, locations..."
          className="w-full pl-11 pr-4 py-3 rounded-2xl bg-zinc-100 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
      </div>

      <div className="flex items-center gap-1.5">
        {(['all', 'people', 'posts', 'hashtags'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize ${
              filter === f
                ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950'
                : 'bg-zinc-100 dark:bg-[#131622] text-zinc-500'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {(filter === 'all' || filter === 'hashtags') && (
        <section>
          <h2 className="text-sm font-semibold mb-2">Active Hashtags</h2>
          {topHashtags.length === 0 ? (
            <p className="text-xs text-zinc-500">No hashtags posted yet. Use #tags in your posts to trend here.</p>
          ) : (
            <div className="flex flex-wrap gap-3 text-sm">
              {topHashtags.map(([tag, count]) => (
                <button
                  key={tag}
                  onClick={() => setQText(tag)}
                  className="text-purple-600 dark:text-purple-400 hover:underline font-medium"
                >
                  {tag} <span className="text-zinc-400 text-xs font-mono tabular-nums">({count})</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {(filter === 'all' || filter === 'people') && (
        <section>
          <h2 className="text-sm font-semibold mb-2.5">Members ({matchedUsers.length})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {matchedUsers.map((p) => (
              <div
                key={p.uid}
                onClick={() => onOpenProfile(p.uid)}
                className="cursor-pointer rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 flex items-center gap-3 hover:border-purple-500/40 transition-colors"
              >
                <Avatar src={p.photoURL} name={p.displayName} size="md" showStatus isOnline={onlineUids.has(p.uid)} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate flex items-center gap-1">
                    {p.displayName} {p.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                  </p>
                  <p className="text-xs text-zinc-500 truncate">
                    @{p.username} · {p.friendsCount} friends
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {(filter === 'all' || filter === 'posts') && (
        <section className="space-y-4">
          <h2 className="text-sm font-semibold">Public Posts ({matchedPosts.length})</h2>
          {matchedPosts.length === 0 ? (
            <p className="text-xs text-zinc-500 py-10 text-center rounded-2xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
              No matching public posts yet.
            </p>
          ) : (
            matchedPosts.map((p) => (
              <PostCard key={p.id} post={p} onOpenProfile={onOpenProfile} onShareToMessage={onSharePostToMessage} />
            ))
          )}
        </section>
      )}
    </div>
  );
}

/* ===================== NOTIFICATIONS ===================== */
export function NotificationsView({ onOpenProfile }: { onOpenProfile: (uid: string) => void }) {
  const { notifications, profilesMap, showToast } = useNexora();
  const [aiSummary, setAiSummary] = useState('');
  const [summarizing, setSummarizing] = useState(false);

  const markAllRead = async () => {
    for (const n of notifications.filter((x) => !x.isRead)) {
      updateDoc(doc(db, 'notifications', n.id), { isRead: true }).catch(() => {});
    }
  };

  const handleSummarize = async () => {
    if (notifications.length === 0 || summarizing) return;
    setSummarizing(true);
    try {
      const list = notifications
        .slice(0, 20)
        .map((n) => `- [${n.isRead ? 'read' : 'unread'}] ${n.title}${n.body ? `: ${n.body}` : ''}`)
        .join('\n');
      const res = await callNexoraGimini({
        mode: 'chat',
        prompt: `Summarize these real NEXORA notifications in 3 concise, friendly bullet points highlighting what needs attention first:\n\n${list}`,
      });
      setAiSummary(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to summarize notifications.', 'error');
    } finally {
      setSummarizing(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display font-bold text-2xl">Notifications</h1>
          <p className="text-xs text-zinc-500">Friend requests, likes, comments, reposts & replies</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={handleSummarize}
              disabled={summarizing}
              className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {summarizing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              AI Summary
            </button>
          )}
          {notifications.some((n) => !n.isRead) && (
            <button
              onClick={markAllRead}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          )}
        </div>
      </div>

      {aiSummary && (
        <div className="rounded-2xl bg-purple-600/5 dark:bg-purple-500/10 border border-purple-500/30 p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-display font-bold text-purple-600 dark:text-purple-400 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Gemini Notification Summary
            </span>
            <button type="button" onClick={() => setAiSummary('')} className="text-zinc-400 hover:text-zinc-700" aria-label="Dismiss summary">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">{aiSummary}</p>
        </div>
      )}

      {notifications.length === 0 ? (
        <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-16 text-center px-6">
          <Bell className="w-9 h-9 mx-auto text-zinc-400 mb-2" />
          <p className="font-display font-bold text-base">You&apos;re all caught up</p>
          <p className="text-xs text-zinc-500 mt-1">Real activity notifications will appear here automatically.</p>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
          {notifications.map((n) => {
            const actor = profilesMap[n.actorUid];
            return (
              <div
                key={n.id}
                onClick={() => {
                  if (!n.isRead) updateDoc(doc(db, 'notifications', n.id), { isRead: true }).catch(() => {});
                  if (n.actorUid) onOpenProfile(n.actorUid);
                }}
                className={`p-4 flex items-start gap-3 cursor-pointer transition-colors ${
                  n.isRead ? 'hover:bg-zinc-50 dark:hover:bg-zinc-900/50' : 'bg-purple-600/5 dark:bg-purple-500/10'
                }`}
              >
                <Avatar src={actor?.photoURL} name={actor?.displayName} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-zinc-900 dark:text-white">{n.title}</p>
                  {n.body && <p className="text-xs text-zinc-500 mt-0.5 truncate">{n.body}</p>}
                  <p className="text-[11px] text-zinc-400 mt-1">{formatRelativeTime(n.createdAt)}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ===================== COMMUNITIES ===================== */
export function CommunitiesView() {
  const { user, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [communities, setCommunities] = useState<CommunityDoc[]>([]);
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Social Club');
  const [filterKind, setFilterKind] = useState<'all' | 'clubs' | 'fans' | 'tech'>('all');
  const [privacy, setPrivacy] = useState<'public' | 'private'>('public');
  const [rules, setRules] = useState('');

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'communities'), where('privacy', 'in', ['public', 'private']), limit(60)),
      (snap) => {
        setCommunities(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityDoc, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'communities')
    );
    return unsub;
  }, [myUid]);

  const handleCreate = async () => {
    if (!myUid || name.trim().length < 2) return;
    try {
      const ref = await addDoc(collection(db, 'communities'), {
        name: name.trim().slice(0, 80),
        description: description.trim().slice(0, 500),
        category: category.slice(0, 40),
        privacy,
        rules: rules.trim().slice(0, 1000),
        creatorUid: myUid,
        membersCount: 1,
        createdAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'communities', ref.id, 'members', myUid), {
        uid: myUid,
        role: 'owner',
        joinedAt: serverTimestamp(),
      });
      setJoinedIds((prev) => new Set(prev).add(ref.id));
      setName('');
      setDescription('');
      setRules('');
      setCreateOpen(false);
      showToast('Community created!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'communities');
    }
  };

  const toggleJoin = async (c: CommunityDoc) => {
    if (!myUid) return;
    const isJoined = joinedIds.has(c.id);
    try {
      if (isJoined) {
        await deleteDoc(doc(db, 'communities', c.id, 'members', myUid));
        await updateDoc(doc(db, 'communities', c.id), { membersCount: increment(-1) });
        setJoinedIds((prev) => {
          const next = new Set(prev);
          next.delete(c.id);
          return next;
        });
      } else {
        await setDoc(doc(db, 'communities', c.id, 'members', myUid), {
          uid: myUid,
          role: 'member',
          joinedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'communities', c.id), { membersCount: increment(1) });
        setJoinedIds((prev) => new Set(prev).add(c.id));
        showToast(`Joined ${c.name}!`, 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `communities/${c.id}/members/${myUid}`);
    }
  };

  const visibleCommunities = communities.filter((c) => {
    const cat = (c.category || '').toLowerCase();
    const n = (c.name || '').toLowerCase();
    if (filterKind === 'clubs') return cat.includes('club') || n.includes('club');
    if (filterKind === 'fans') return cat.includes('fan') || n.includes('fan');
    if (filterKind === 'tech') return cat.includes('tech') || cat.includes('study') || cat.includes('learn');
    return true;
  });

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl">NEXORA Communities &amp; Social Clubs</h1>
          <p className="text-xs text-zinc-500">Social clubs, creator fan hubs &amp; interest communities separate from personal friendships</p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="px-4 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Create Club / Community
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', 'All Spaces'],
            ['clubs', 'Social Clubs'],
            ['fans', 'Creator Fan Clubs'],
            ['tech', 'Study & Tech'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilterKind(id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
              filterKind === id ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {visibleCommunities.length === 0 ? (
        <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-16 text-center px-6">
          <Users className="w-9 h-9 mx-auto text-zinc-400 mb-2" />
          <p className="font-display font-bold text-base">No communities match this filter yet</p>
          <p className="text-xs text-zinc-500 mt-1">Start a Social Club, Creator Fan Club, or interest hub with custom rules.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleCommunities.map((c) => {
            const joined = joinedIds.has(c.id) || c.creatorUid === myUid;
            return (
              <div key={c.id} className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-xs text-zinc-500 capitalize">
                    {c.category} · {c.privacy} · <span className="tabular-nums">{c.membersCount} members</span>
                  </p>
                  <h3 className="font-display font-bold text-lg mt-1">{c.name}</h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">{c.description}</p>
                  {c.rules && <p className="text-xs text-zinc-500 mt-2">Rules: {c.rules}</p>}
                </div>
                {c.creatorUid !== myUid && (
                  <button
                    onClick={() => toggleJoin(c)}
                    className={`w-fit px-4 py-2 rounded-xl text-xs font-semibold ${
                      joined ? 'border border-zinc-300 dark:border-zinc-700' : 'nexora-gradient text-white'
                    }`}
                  >
                    {joined ? 'Leave Community' : 'Join Community'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">New Community or Club</h3>
              <button onClick={() => setCreateOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['Social Club', 'Creator Fan Club', 'Study & Tech', 'Music & Arts', 'Local Meetup'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCategory(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                    category === preset ? 'bg-purple-600 text-white' : 'bg-zinc-100 dark:bg-zinc-900'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Community or club name" className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm" />
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Description" className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm" />
            <div className="flex gap-2">
              <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="flex-1 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs" />
              <select value={privacy} onChange={(e) => setPrivacy(e.target.value as 'public' | 'private')} className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold">
                <option value="public">Public</option>
                <option value="private">Private</option>
              </select>
            </div>
            <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={2} placeholder="Community rules (optional)" className="w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs" />
            <button onClick={handleCreate} className="w-full py-2.5 rounded-xl nexora-gradient text-white text-sm font-semibold">
              Create
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ===================== LIVE & EVENTS ===================== */
export function EventsView() {
  const { user, profilesMap, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [events, setEvents] = useState<EventDoc[]>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [isLive, setIsLive] = useState(false);

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'events'), where('privacy', 'in', ['public', 'friends']), limit(60)),
      (snap) => setEvents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventDoc, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'events')
    );
    return unsub;
  }, [myUid]);

  const handleCreate = async () => {
    if (!myUid || title.trim().length < 2) return;
    try {
      await addDoc(collection(db, 'events'), {
        title: title.trim().slice(0, 100),
        description: description.trim().slice(0, 500),
        location: location.trim().slice(0, 120),
        startsAt: startsAt || new Date().toISOString().slice(0, 16),
        privacy: 'public',
        isLive,
        hostUid: myUid,
        attendeesCount: 1,
        createdAt: serverTimestamp(),
      });
      setTitle('');
      setDescription('');
      setLocation('');
      setOpen(false);
      showToast(isLive ? 'Live room created!' : 'Event scheduled!', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.CREATE, 'events');
    }
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl">Live Rooms & Events</h1>
          <p className="text-xs text-zinc-500">Time-zone friendly events and community live sessions</p>
        </div>
        <button onClick={() => setOpen(true)} className="px-4 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Create Event
        </button>
      </div>

      {events.length === 0 ? (
        <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-16 text-center px-6">
          <Calendar className="w-9 h-9 mx-auto text-zinc-400 mb-2" />
          <p className="font-display font-bold text-base">No scheduled events or live rooms</p>
          <p className="text-xs text-zinc-500 mt-1">Host a live Q&amp;A room or create an upcoming social calendar event.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => (
            <div key={ev.id} className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>{ev.startsAt.replace('T', ' · ')}</span>
                {ev.isLive && (
                  <span className="text-pink-500 font-semibold inline-flex items-center gap-1">
                    <Radio className="w-3.5 h-3.5" /> Live
                  </span>
                )}
              </div>
              <h3 className="font-display font-bold text-lg">{ev.title}</h3>
              {ev.description && <p className="text-sm text-zinc-600 dark:text-zinc-400">{ev.description}</p>}
              <p className="text-xs text-zinc-500">
                Hosted by {profilesMap[ev.hostUid]?.displayName || 'Member'} · <span className="tabular-nums">{ev.attendeesCount} going</span>
              </p>
              <button
                onClick={async () => {
                  try {
                    await setDoc(doc(db, 'events', ev.id, 'attendees', myUid), {
                      uid: myUid,
                      status: 'going',
                      createdAt: serverTimestamp(),
                    });
                    await updateDoc(doc(db, 'events', ev.id), { attendeesCount: increment(1) });
                    showToast('RSVP confirmed!', 'success');
                  } catch (err) {
                    showToast(formatFirestoreError(err).message, 'error');
                    handleFirestoreError(err, OperationType.WRITE, `events/${ev.id}`);
                  }
                }}
                className="px-4 py-1.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold"
              >
                RSVP Going
              </button>
            </div>
          ))}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Create Event / Live Room</h3>
              <button onClick={() => setOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event title" className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm" />
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Details" className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location or stream link" className="w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs" />
            <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs" />
            <label className="flex items-center gap-2 text-xs font-medium">
              <input type="checkbox" checked={isLive} onChange={(e) => setIsLive(e.target.checked)} className="accent-pink-500" />
              Mark as Live Room now
            </label>
            <button onClick={handleCreate} className="w-full py-2.5 rounded-xl nexora-gradient text-white text-sm font-semibold">
              Publish Event
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ===================== CREATOR STUDIO (Real Analytics, Zero Followers) ===================== */
export function CreatorStudioView() {
  const { user, getFriendUids } = useNexora();
  const myUid = user?.uid || '';
  const [myPosts, setMyPosts] = useState<PostDoc[]>([]);
  const [studioTab, setStudioTab] = useState<'analytics' | 'poster_thumb' | 'fonts' | 'collabs' | 'contests'>('analytics');

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'posts'), where('authorUid', '==', myUid), limit(150)),
      (snap) => {
        setMyPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
    );
    return unsub;
  }, [myUid]);

  const published = myPosts.filter((p) => !p.isDraft);
  const drafts = myPosts.filter((p) => p.isDraft);
  const reels = published.filter((p) => p.kind === 'reel');
  const totalLikes = published.reduce((acc, p) => acc + (p.likesCount || 0), 0);
  const totalComments = published.reduce((acc, p) => acc + (p.commentsCount || 0), 0);
  const totalReposts = published.reduce((acc, p) => acc + (p.repostsCount || 0), 0);
  const totalSaves = published.reduce((acc, p) => acc + (p.savesCount || 0), 0);
  const friendsCount = getFriendUids(myUid).length;

  const stats = [
    { label: 'Friends', value: friendsCount },
    { label: 'Published Posts', value: published.length - reels.length },
    { label: 'Reels', value: reels.length },
    { label: 'Drafts', value: drafts.length },
    { label: 'Total Likes', value: totalLikes },
    { label: 'Total Comments', value: totalComments },
    { label: 'Total Reposts', value: totalReposts },
    { label: 'Total Saves', value: totalSaves },
  ];

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl">Creator Studio 4.0</h1>
        <p className="text-xs text-zinc-500">Live analytics, AI Poster &amp; Thumbnail Studio, Custom Fonts, Collabs &amp; Contests</p>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            ['analytics', 'Overview & Analytics'],
            ['poster_thumb', 'AI Poster & Thumbnail'],
            ['fonts', 'Custom Font Studio'],
            ['collabs', 'Collab Finder'],
            ['contests', 'Creative Contests'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setStudioTab(id)}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-display font-semibold shrink-0 transition-colors ${
              studioTab === id
                ? 'nexora-gradient text-white'
                : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {studioTab === 'analytics' ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {stats.map((s) => (
              <div key={s.label} className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4">
                <p className="text-xs text-zinc-500">{s.label}</p>
                <p className="font-display font-extrabold text-2xl mt-1 font-mono tabular-nums text-zinc-950 dark:text-white">
                  {s.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5">
            <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-purple-600" /> Content Performance
            </h2>
            {published.length === 0 ? (
              <p className="text-xs text-zinc-500 py-8 text-center">
                Publish your first post or reel to track real engagement metrics here.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Type</th>
                      <th className="py-2 pr-3 font-medium">Caption</th>
                      <th className="py-2 px-2 font-medium text-right">Likes</th>
                      <th className="py-2 px-2 font-medium text-right">Comments</th>
                      <th className="py-2 px-2 font-medium text-right">Saves</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {published.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-3 capitalize text-zinc-500">{p.kind}</td>
                        <td className="py-2.5 pr-3 max-w-xs truncate font-medium">{p.caption || '(Media only)'}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.likesCount}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.commentsCount}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.savesCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <CreatorStudio40Suite key={studioTab} initialTab={studioTab} />
      )}
    </div>
  );
}

/* ===================== ENTERTAINMENT HUB ===================== */
export function EntertainmentView({
  onOpenMusic,
  onOpenGimini,
}: {
  onOpenMusic: () => void;
  onOpenGimini: () => void;
}) {
  const [tab, setTab] = useState<'hub' | 'games' | 'music_challenge' | 'talent'>('hub');
  const [quizScore, setQuizScore] = useState<number | null>(null);
  const [selected, setSelected] = useState<Record<number, number>>({});

  const questions = [
    {
      q: 'Who is the Founder of NEXORA?',
      opts: ['Santosh Timilsaina', 'Alex Mercer', 'Rohan Sharma', 'Liam Chen'],
      ans: 0,
    },
    {
      q: 'Which dot color indicates a friend is ONLINE on NEXORA?',
      opts: ['Blue dot', 'Pink dot', 'Yellow dot', 'Gray dot'],
      ans: 1,
    },
    {
      q: 'What relationship model powers NEXORA?',
      opts: ['Unidirectional followers', 'Mutual accepted friendships', 'Anonymous boards', 'Invite codes'],
      ans: 1,
    },
  ];

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl">NEXORA Entertainment 4.0</h1>
        <p className="text-xs text-zinc-500">Multiplayer mini-games, music discovery challenges, digital talent shows &amp; quizzes</p>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            ['hub', 'Hub & Quiz Arena'],
            ['games', 'Multiplayer Mini Games'],
            ['music_challenge', 'Music Discovery Challenge'],
            ['talent', 'Digital Talent Show'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-display font-semibold shrink-0 transition-colors ${
              tab === id
                ? 'nexora-gradient text-white'
                : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'hub' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              onClick={onOpenMusic}
              className="text-left rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 hover:border-purple-500/50 transition-colors"
            >
              <Headphones className="w-6 h-6 text-purple-600 mb-3" />
              <h3 className="font-display font-bold text-base">Listen Together</h3>
              <p className="text-xs text-zinc-500 mt-1">Stream licensed 30-second previews from the centralized Music Library.</p>
            </button>
            <button
              onClick={onOpenGimini}
              className="text-left rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 hover:border-pink-500/50 transition-colors"
            >
              <Sparkles className="w-6 h-6 text-pink-500 mb-3" />
              <h3 className="font-display font-bold text-base">Google Gemini</h3>
              <p className="text-xs text-zinc-500 mt-1">Chat, generate captions, hashtags &amp; translations with Google Gemini.</p>
            </button>
            <button
              onClick={() => setTab('talent')}
              className="text-left rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 hover:border-orange-500/50 transition-colors"
            >
              <Award className="w-6 h-6 text-orange-500 mb-3" />
              <h3 className="font-display font-bold text-base">Digital Talent Show</h3>
              <p className="text-xs text-zinc-500 mt-1">Perform music, art, or spoken word on stage and applaud fellow creators.</p>
            </button>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Gamepad2 className="w-5 h-5 text-purple-600" />
              <h2 className="font-display font-bold text-lg">NEXORA Quiz Arena</h2>
            </div>
            {questions.map((item, qi) => (
              <div key={qi} className="space-y-2">
                <p className="text-sm font-semibold">
                  {qi + 1}. {item.q}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {item.opts.map((opt, oi) => (
                    <button
                      key={opt}
                      onClick={() => setSelected((prev) => ({ ...prev, [qi]: oi }))}
                      className={`px-3.5 py-2 rounded-xl text-left text-xs font-medium border transition-colors ${
                        selected[qi] === oi
                          ? 'border-purple-600 bg-purple-600/10 text-purple-700 dark:text-purple-300'
                          : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => {
                  const correct = questions.filter((q, i) => selected[i] === q.ans).length;
                  setQuizScore(correct);
                }}
                className="px-5 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold"
              >
                Check Answers
              </button>
              {quizScore !== null && (
                <p className="text-sm font-display font-bold font-mono tabular-nums text-purple-600 dark:text-purple-400">
                  Score: {quizScore} / {questions.length}
                </p>
              )}
            </div>
          </div>
        </>
      )}

      {tab === 'games' && <MultiplayerMiniGamesPanel />}
      {tab === 'music_challenge' && <MusicDiscoveryChallengePanel />}
      {tab === 'talent' && <DigitalTalentShowPanel />}
    </div>
  );
}

/* ===================== SETTINGS & DIGITAL WELLBEING ===================== */
export function SettingsView() {
  const {
    user,
    myProfile,
    myPrivate,
    blocks,
    profilesMap,
    unblockUser,
    darkMode,
    toggleDarkMode,
    sessionSeconds,
    emailVerified,
    resendVerificationEmail,
    refreshAuthUser,
    sendPasswordReset,
    changePassword,
    updatePrivateAccount,
    updatePresenceVisibility,
    logout,
    showToast,
  } = useNexora();

  const myUid = user?.uid || '';
  const providers = (user?.providerData || []).map((p) => p.providerId);
  const hasPasswordProvider = providers.includes('password');
  const [secBusy, setSecBusy] = useState<'verify' | 'refresh' | 'reset' | 'password' | null>(null);
  const [showPwForm, setShowPwForm] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [verifyFeedback, setVerifyFeedback] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(null);

  const handleResendVerify = async () => {
    setSecBusy('verify');
    setVerifyFeedback(null);
    try {
      await resendVerificationEmail();
      setVerifyFeedback({
        tone: 'success',
        text: `Verification email sent to ${user?.email || 'your inbox'}. Open the link (check Spam/Promotions), then click Refresh Status.`,
      });
    } catch (err) {
      const msg = formatAuthError(err);
      setVerifyFeedback({ tone: 'error', text: msg });
      showToast(msg, 'error');
    } finally {
      setSecBusy(null);
    }
  };

  const handleRefreshVerify = async () => {
    setSecBusy('refresh');
    setVerifyFeedback(null);
    try {
      const verified = await refreshAuthUser();
      if (verified) {
        setVerifyFeedback({ tone: 'success', text: 'Email verified! Your security status is up to date.' });
        showToast('Email verified!', 'success');
      } else {
        const msg = 'Email verification is still pending. Click the link in your email inbox first, then tap Refresh Status.';
        setVerifyFeedback({ tone: 'info', text: msg });
        showToast(msg, 'info');
      }
    } catch (err) {
      const msg = formatAuthError(err);
      setVerifyFeedback({ tone: 'error', text: msg });
      showToast(msg, 'error');
    } finally {
      setSecBusy(null);
    }
  };

  const handleSendReset = async () => {
    if (!user?.email) return;
    setSecBusy('reset');
    try {
      await sendPasswordReset(user.email);
      showToast(`Password reset link sent to ${user.email}.`, 'success');
    } catch (err) {
      showToast(formatAuthError(err), 'error');
    } finally {
      setSecBusy(null);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (newPw.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPw !== confirmNewPw) {
      setPwError('New passwords do not match.');
      return;
    }
    setSecBusy('password');
    try {
      await changePassword(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      setConfirmNewPw('');
      setShowPwForm(false);
    } catch (err) {
      setPwError(formatAuthError(err));
    } finally {
      setSecBusy(null);
    }
  };

  const handleCopyUid = async () => {
    if (!myUid) return;
    try {
      await navigator.clipboard.writeText(myUid);
      showToast('Account ID copied.', 'success');
    } catch {
      showToast('Could not copy Account ID.', 'error');
    }
  };

  const providerLabel = (id: string) => {
    if (id === 'google.com') return 'Google';
    if (id === 'password') return 'Email & Password';
    if (id === 'phone') return 'Phone OTP';
    return id;
  };

  const updateSetting = async (patch: Record<string, unknown>) => {
    if (!myUid) return;
    try {
      if (myPrivate) {
        await updateDoc(doc(db, 'users', myUid), { ...patch, updatedAt: serverTimestamp() });
      } else {
        await setDoc(
          doc(db, 'users', myUid),
          {
            uid: myUid,
            email: (user?.email || '').slice(0, 254),
            language: 'en',
            quietMode: false,
            focusMode: false,
            ...patch,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      showToast('Setting saved.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.UPDATE, `users/${myUid}`);
    }
  };

  const handleExportData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      platform: 'NEXORA',
      profile: myProfile,
      account: myPrivate,
      blocks,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexora-data-${myProfile?.username || 'export'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Your NEXORA data export downloaded.', 'success');
  };

  const mins = Math.floor(sessionSeconds / 60);
  const secs = sessionSeconds % 60;

  return (
    <div className="max-w-2xl mx-auto w-full space-y-5">
      <div>
        <h1 className="font-display font-bold text-2xl">Settings & Wellbeing</h1>
        <p className="text-xs text-zinc-500">Account, privacy, accessibility, appearance & digital wellbeing</p>
      </div>

      {/* Appearance */}
      <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <h2 className="text-sm font-semibold">Appearance & Accessibility</h2>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Theme Mode</p>
            <p className="text-xs text-zinc-500">{darkMode ? 'Dark Mode active' : 'Light Mode active'}</p>
          </div>
          <button
            onClick={toggleDarkMode}
            className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-2"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {darkMode ? 'Switch to Light' : 'Switch to Dark'}
          </button>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Font Size</p>
            <p className="text-xs text-zinc-500">Adjust reading scale across NEXORA</p>
          </div>
          <div className="flex gap-1">
            {(['sm', 'md', 'lg'] as const).map((sz) => (
              <button
                key={sz}
                onClick={() => updateSetting({ fontSize: sz })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase ${
                  (myPrivate?.fontSize || 'md') === sz ? 'bg-purple-600 text-white' : 'bg-zinc-100 dark:bg-zinc-900'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Language</p>
            <p className="text-xs text-zinc-500">Preferred display and AI translation language</p>
          </div>
          <select
            value={myPrivate?.language || 'en'}
            onChange={(e) => updateSetting({ language: e.target.value })}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
            aria-label="Language"
          >
            <option value="en">English</option>
            <option value="ne">Nepali (नेपाली)</option>
            <option value="hi">Hindi (हिन्दी)</option>
            <option value="es">Spanish (Español)</option>
            <option value="fr">French (Français)</option>
            <option value="de">German (Deutsch)</option>
            <option value="ar">Arabic (العربية)</option>
            <option value="ja">Japanese (日本語)</option>
            <option value="ko">Korean (한국어)</option>
            <option value="zh">Chinese (中文)</option>
            <option value="pt">Portuguese (Português)</option>
          </select>
        </div>

        <label className="flex items-center justify-between cursor-pointer">
          <div>
            <p className="text-sm font-medium">Reduced Motion</p>
            <p className="text-xs text-zinc-500">Minimize UI transitions and animations</p>
          </div>
          <input
            type="checkbox"
            checked={Boolean(myPrivate?.reducedMotion)}
            onChange={(e) => updateSetting({ reducedMotion: e.target.checked })}
            className="w-4 h-4 accent-purple-600"
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer">
          <div>
            <p className="text-sm font-medium">High Contrast Mode</p>
            <p className="text-xs text-zinc-500">Sharpen focus outlines and text contrast</p>
          </div>
          <input
            type="checkbox"
            checked={Boolean(myPrivate?.highContrast)}
            onChange={(e) => updateSetting({ highContrast: e.target.checked })}
            className="w-4 h-4 accent-purple-600"
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer">
          <div>
            <p className="text-sm font-medium">Screen Reader Hints</p>
            <p className="text-xs text-zinc-500">Enable descriptive accessibility labels and AI alt-text prompts</p>
          </div>
          <input
            type="checkbox"
            checked={Boolean(myPrivate?.screenReaderHints)}
            onChange={(e) => updateSetting({ screenReaderHints: e.target.checked })}
            className="w-4 h-4 accent-purple-600"
          />
        </label>

        <AiAccessibilityHelperCard />
      </div>

      {/* Privacy & Presence */}
      <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <h2 className="text-sm font-semibold">Privacy, Safety &amp; Online Presence</h2>

        <label className="flex items-center justify-between cursor-pointer gap-4">
          <div>
            <p className="text-sm font-medium">Private Account</p>
            <p className="text-xs text-zinc-500">Limit visibility of your profile posts to accepted mutual friends</p>
          </div>
          <input
            type="checkbox"
            checked={Boolean(myProfile?.isPrivate)}
            onChange={(e) => updatePrivateAccount(e.target.checked)}
            className="w-4 h-4 accent-purple-600 shrink-0"
          />
        </label>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Friend Requests</p>
            <p className="text-xs text-zinc-500">Who can send you mutual friend requests</p>
          </div>
          <select
            value={myPrivate?.friendRequestPermission || 'everyone'}
            onChange={(e) => updateSetting({ friendRequestPermission: e.target.value })}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            <option value="everyone">Everyone</option>
            <option value="friends_of_friends">Friends of Friends</option>
          </select>
        </div>

        <label className="flex items-center justify-between cursor-pointer gap-4">
          <div>
            <p className="text-sm font-medium">Hide Activity Status</p>
            <p className="text-xs text-zinc-500">Turn off your live Pink online dot and last seen timestamp</p>
          </div>
          <input
            type="checkbox"
            checked={Boolean(myProfile?.hideActivityStatus)}
            onChange={(e) => updatePresenceVisibility(e.target.checked)}
            className="w-4 h-4 accent-pink-500 shrink-0"
          />
        </label>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Message Privacy</p>
            <p className="text-xs text-zinc-500">Who can start a new chat with you</p>
          </div>
          <select
            value={myPrivate?.messagePrivacy || 'everyone'}
            onChange={(e) => updateSetting({ messagePrivacy: e.target.value })}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            <option value="everyone">Everyone</option>
            <option value="friends">Friends Only</option>
          </select>
        </div>

        <label className="flex items-center justify-between cursor-pointer gap-4">
          <div>
            <p className="text-sm font-medium">Quiet Mode</p>
            <p className="text-xs text-zinc-500">Silence non-urgent notification sounds</p>
          </div>
          <input
            type="checkbox"
            checked={Boolean(myPrivate?.quietMode)}
            onChange={(e) => updateSetting({ quietMode: e.target.checked })}
            className="w-4 h-4 accent-purple-600 shrink-0"
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer gap-4">
          <div>
            <p className="text-sm font-medium">Notification Sound</p>
            <p className="text-xs text-zinc-500">Play subtle audio cues for incoming messages and notifications</p>
          </div>
          <input
            type="checkbox"
            checked={myPrivate?.notificationSound !== false}
            onChange={(e) => updateSetting({ notificationSound: e.target.checked })}
            className="w-4 h-4 accent-purple-600 shrink-0"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Custom Notification Tone</p>
            <p className="text-xs text-zinc-500">Choose your preferred Web Audio chime</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={myPrivate?.notificationTone || 'chime'}
              onChange={(e) => {
                const t = e.target.value as NexoraSoundTone;
                updateSetting({ notificationTone: t });
                playNexoraSound(t);
              }}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold capitalize"
              aria-label="Notification tone"
            >
              <option value="chime">Chime</option>
              <option value="pulse">Pulse</option>
              <option value="soft">Soft</option>
              <option value="arcade">Arcade</option>
            </select>
            <button
              type="button"
              onClick={() => playNexoraSound(myPrivate?.notificationTone || 'chime')}
              className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1"
            >
              <Volume2 className="w-3.5 h-3.5" /> Test
            </button>
          </div>
        </div>
      </div>

      {/* Account Security, Verification & Session Management */}
      <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-purple-600" />
            Account Security &amp; Session
          </h2>
          <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            Session active
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800">
            <p className="text-zinc-500 mb-0.5">Sign-In Method</p>
            <p className="font-semibold text-zinc-900 dark:text-zinc-100">
              {providers.length > 0 ? providers.map(providerLabel).join(', ') : 'Firebase Auth'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800">
            <p className="text-zinc-500 mb-0.5">Last Sign-In</p>
            <p className="font-semibold text-zinc-900 dark:text-zinc-100">
              {user?.metadata?.lastSignInTime
                ? new Date(user.metadata.lastSignInTime).toLocaleString()
                : 'Current session'}
            </p>
          </div>
        </div>

        {user?.email && (
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-zinc-500">Email Verification</p>
                <p className="font-semibold truncate">{user.email}</p>
              </div>
              {emailVerified ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                  <MailCheck className="w-3.5 h-3.5" /> Verified
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                    Pending
                  </span>
                  <button
                    type="button"
                    onClick={handleResendVerify}
                    disabled={secBusy !== null}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-60"
                  >
                    {secBusy === 'verify' ? 'Sending…' : 'Resend Email'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRefreshVerify}
                    disabled={secBusy !== null}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 font-semibold inline-flex items-center gap-1 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${secBusy === 'refresh' ? 'animate-spin' : ''}`} />
                    Refresh Status
                  </button>
                </div>
              )}
            </div>
            {verifyFeedback && !emailVerified && (
              <p
                className={`text-[11px] leading-relaxed ${
                  verifyFeedback.tone === 'error'
                    ? 'text-red-600 dark:text-red-400'
                    : verifyFeedback.tone === 'success'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {verifyFeedback.text}
              </p>
            )}
          </div>
        )}

        {user?.phoneNumber && (
          <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 text-xs">
            <div>
              <p className="text-zinc-500">Verified Phone Number</p>
              <p className="font-mono font-semibold">{user.phoneNumber}</p>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
              <Check className="w-3.5 h-3.5" /> Verified
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <p className="text-zinc-500">Authenticated User ID</p>
            <p className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 truncate">{myUid}</p>
          </div>
          <button
            type="button"
            onClick={handleCopyUid}
            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 font-semibold inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <Copy className="w-3 h-3" /> Copy ID
          </button>
        </div>

        {/* Password & Account Recovery Actions */}
        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap gap-2">
            {hasPasswordProvider && (
              <button
                type="button"
                onClick={() => {
                  setShowPwForm((v) => !v);
                  setPwError(null);
                }}
                className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Lock className="w-3.5 h-3.5" /> {showPwForm ? 'Cancel Password Change' : 'Change Password'}
              </button>
            )}
            {user?.email && (
              <button
                type="button"
                onClick={handleSendReset}
                disabled={secBusy !== null}
                className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-60"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {secBusy === 'reset' ? 'Sending…' : 'Send Recovery Email'}
              </button>
            )}
          </div>

          {showPwForm && hasPasswordProvider && (
            <form onSubmit={handleUpdatePassword} className="space-y-2.5 p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
              {pwError && (
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">{pwError}</p>
              )}
              <input
                type="password"
                required
                autoComplete="current-password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Current password"
                className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-xs"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmNewPw}
                  onChange={(e) => setConfirmNewPw(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-[#0D101B] border border-zinc-200 dark:border-zinc-800 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={secBusy === 'password'}
                className="px-4 py-2 rounded-lg bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700 disabled:opacity-60"
              >
                {secBusy === 'password' ? 'Updating…' : 'Update Password'}
              </button>
            </form>
          )}
          <p className="text-[11px] text-zinc-500">
            Your session stays securely signed in on this device until you log out or your session expires.
          </p>
        </div>
      </div>

      {/* Digital Wellbeing (real session timer) */}
      <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Clock className="w-5 h-5 text-orange-500" />
          <div>
            <p className="text-sm font-semibold">Active Session Time</p>
            <p className="text-xs text-zinc-500">Real elapsed time in this session</p>
          </div>
        </div>
        <span className="font-mono font-bold text-lg tabular-nums">
          {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
        </span>
      </div>

      {/* Blocked Users */}
      {blocks.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
          <h2 className="text-sm font-semibold">Blocked & Restricted ({blocks.length})</h2>
          {blocks.map((b) => (
            <div key={b.id} className="flex items-center justify-between text-sm">
              <span>{profilesMap[b.blockedUid]?.displayName || b.blockedUid}</span>
              <button onClick={() => unblockUser(b.blockedUid)} className="text-xs font-semibold text-purple-600 hover:underline">
                Unblock
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Personal Data & Cross-Device Synchronization Dashboard */}
      <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold inline-flex items-center gap-2">
            <Database className="w-4 h-4 text-purple-600" /> Personal Data &amp; Cross-Device Sync
          </h2>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            <Wifi className="w-3.5 h-3.5" /> Firestore Cloud Synced
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900">
            <p className="text-zinc-500">Friends Synced</p>
            <p className="font-mono font-bold text-base mt-0.5 tabular-nums">{myProfile?.friendsCount ?? 0}</p>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900">
            <p className="text-zinc-500">Profile Frame</p>
            <p className="font-semibold capitalize mt-0.5">{myProfile?.profileFrame || 'none'}</p>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900">
            <p className="text-zinc-500">Interests</p>
            <p className="font-mono font-bold text-base mt-0.5 tabular-nums">{myProfile?.interests?.length || 0}</p>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900">
            <p className="text-zinc-500">Blocked Users</p>
            <p className="font-mono font-bold text-base mt-0.5 tabular-nums">{blocks.length}</p>
          </div>
        </div>
        <p className="text-xs text-zinc-500 pt-1">
          Signed in as {user?.email || user?.phoneNumber || myProfile?.displayName || 'Authenticated member'} · Real-time cross-device sync enabled for Web &amp; Android.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportData}
            className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export My Data (JSON)
          </button>
          <button
            onClick={logout}
            className="px-4 py-2 rounded-xl bg-red-600/10 text-red-600 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-red-600/20"
          >
            <LogOut className="w-3.5 h-3.5" /> Logout
          </button>
        </div>
        <p className="text-[11px] text-zinc-400 pt-2">
          NEXORA · Founded by {FOUNDER_INFO.name} ({FOUNDER_INFO.born}) · © {new Date().getFullYear()} NEXORA
        </p>
      </div>
    </div>
  );
}

/* ===================== ADMIN DASHBOARD (Verified Admin Only) ===================== */
export function AdminDashboardView() {
  const { isAdmin, profilesList, friendships, notes, onlineUids, showToast } = useNexora();
  const [reports, setReports] = useState<ReportDoc[]>([]);
  const [counts, setCounts] = useState({ posts: 0, reels: 0, stories: 0, requests: 0, calls: 0, communities: 0 });
  const [health, setHealth] = useState<{ ok: boolean; onlineUsersCount: number; uptimeSeconds: number; uploadedFiles: number; uploadBytes: number } | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    const load = async () => {
      try {
        const [postsSnap, storiesSnap, reqSnap, callsSnap, commSnap, h] = await Promise.all([
          getDocs(query(collection(db, 'posts'), limit(500))),
          getDocs(query(collection(db, 'stories'), limit(500))),
          getDocs(query(collection(db, 'friendRequests'), limit(500))),
          getDocs(query(collection(db, 'calls'), limit(500))),
          getDocs(query(collection(db, 'communities'), limit(500))),
          fetchServerHealth(),
        ]);
        const postsDocs = postsSnap.docs.map((d) => d.data() as PostDoc);
        setCounts({
          posts: postsDocs.filter((p) => p.kind !== 'reel').length,
          reels: postsDocs.filter((p) => p.kind === 'reel').length,
          stories: storiesSnap.size,
          requests: reqSnap.docs.filter((d) => d.data().status === 'pending').length,
          calls: callsSnap.size,
          communities: commSnap.size,
        });
        setHealth(h);
      } catch (err) {
        console.error('Admin load error:', err);
      }
    };
    load();

    const unsub = onSnapshot(
      query(collection(db, 'reports'), limit(100)),
      (snap) => setReports(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReportDoc, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );
    return unsub;
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto py-20 text-center">
        <Shield className="w-10 h-10 mx-auto text-red-500 mb-3" />
        <h2 className="font-display font-bold text-xl">Authorized Administrators Only</h2>
        <p className="text-sm text-zinc-500 mt-1">Your account does not have administrator permissions.</p>
      </div>
    );
  }

  const totalUsers = profilesList.length;
  const activePct = totalUsers > 0 ? Math.round((onlineUids.size / totalUsers) * 100) : 0;

  const kpis = [
    { label: 'Total Users', value: totalUsers },
    { label: 'Online Users', value: `${onlineUids.size} (${activePct}%)` },
    { label: 'Total Posts', value: counts.posts },
    { label: 'Total Reels', value: counts.reels },
    { label: 'Active Stories', value: counts.stories },
    { label: 'Active Notes', value: notes.length },
    { label: 'Friendships', value: friendships.length },
    { label: 'Pending Requests', value: counts.requests },
    { label: 'Total Calls', value: counts.calls },
    { label: 'Communities', value: counts.communities },
    { label: 'Open Reports', value: reports.filter((r) => r.status === 'open').length },
    { label: 'Uploaded Media', value: health ? `${health.uploadedFiles} (${(health.uploadBytes / 1048576).toFixed(1)} MB)` : '—' },
  ];

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-bold text-2xl">NEXORA Admin Dashboard</h1>
          <p className="text-xs text-zinc-500">
            Live database metrics, moderation queue & server health
            {health ? ` · Uptime ${Math.floor(health.uptimeSeconds / 60)}m` : ''}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4">
            <p className="text-xs text-zinc-500">{k.label}</p>
            <p className="font-display font-extrabold text-xl mt-1 font-mono tabular-nums">{k.value}</p>
          </div>
        ))}
      </div>

      {/* User Verification Management */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5">
        <h2 className="text-sm font-semibold mb-3">Account Management ({profilesList.length})</h2>
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {profilesList.map((p) => (
            <div key={p.uid} className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar src={p.photoURL} name={p.displayName} size="sm" showStatus isOnline={onlineUids.has(p.uid)} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate flex items-center gap-1">
                    {p.displayName} {p.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                  </p>
                  <p className="text-xs text-zinc-500 truncate">@{p.username} · {p.friendsCount} friends</p>
                </div>
              </div>
              <button
                onClick={async () => {
                  try {
                    await updateDoc(doc(db, 'profiles', p.uid), {
                      isVerified: !p.isVerified,
                      updatedAt: serverTimestamp(),
                    });
                    showToast(p.isVerified ? 'Verification removed.' : 'User verified!', 'success');
                  } catch (err) {
                    showToast(formatFirestoreError(err).message, 'error');
                    handleFirestoreError(err, OperationType.UPDATE, `profiles/${p.uid}`);
                  }
                }}
                className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {p.isVerified ? 'Unverify' : 'Verify Badge'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Moderation Reports */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5">
        <h2 className="text-sm font-semibold mb-3">Content & User Reports ({reports.length})</h2>
        {reports.length === 0 ? (
          <p className="text-xs text-zinc-500 py-6 text-center">No moderation reports submitted.</p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {reports.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-zinc-500 capitalize">
                    {r.targetType} · Status: <span className="font-semibold text-zinc-900 dark:text-white">{r.status}</span>
                  </p>
                  <p className="text-sm mt-0.5">{r.reason}</p>
                </div>
                {r.status === 'open' && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={async () => {
                        try {
                          await updateDoc(doc(db, 'reports', r.id), { status: 'resolved', updatedAt: serverTimestamp() });
                          showToast('Report resolved.', 'success');
                        } catch (err) {
                          showToast(formatFirestoreError(err).message, 'error');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" /> Resolve
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          await updateDoc(doc(db, 'reports', r.id), { status: 'dismissed', updatedAt: serverTimestamp() });
                          showToast('Report dismissed.', 'info');
                        } catch (err) {
                          showToast(formatFirestoreError(err).message, 'error');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <X className="w-3 h-3" /> Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
