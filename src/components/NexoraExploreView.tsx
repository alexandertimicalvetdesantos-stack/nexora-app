import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CloudSun,
  Compass,
  Film,
  Flame,
  Globe,
  Hash,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  Newspaper,
  Orbit,
  Play,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
  Clock,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  formatFirestoreError,
  formatRelativeTime,
  handleFirestoreError,
  isSafeUrl,
  OperationType,
} from '../lib/firebase';
import { fetchSportsScoreboard, type SportsMatch } from '../lib/api';
import { useNexora } from '../context/NexoraContext';
import { Avatar, VerifiedBadge } from './Avatar';
import { PostCard } from './PostCard';
import { FriendsView } from './FriendsView';
import type { GlobalTabId } from './global/GlobalExploreView';
import { LiveScoreCenterScreen } from './universe/SportsUniverseScreens';
import type { CommunityDoc, PostDoc, Profile } from '../types';

const GlobalExploreView = lazy(() => import('./global/GlobalExploreView'));

export type ExploreFilterTab =
  | 'all'
  | 'friends'
  | 'global'
  | 'people'
  | 'creators'
  | 'posts'
  | 'reels'
  | 'hashtags'
  | 'communities'
  | 'sports';

interface NexoraExploreViewProps {
  initialSection?: ExploreFilterTab;
  onSectionHandled?: () => void;
  onOpenProfile: (uid: string) => void;
  onStartChat: (uid: string) => void;
  onSharePostToMessage: (post: PostDoc) => void;
  onOpenReels: () => void;
  onOpenCommunity: (groupId?: string) => void;
  onOpenUniverse: () => void;
  onOpenMusic: () => void;
}

function getCreatedMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  return (ts as { toMillis?: () => number }).toMillis?.() || 0;
}

function getEngagementScore(p: PostDoc): number {
  return (p.likesCount || 0) + (p.commentsCount || 0) * 2 + (p.repostsCount || 0) * 2 + (p.savesCount || 0);
}

export function NexoraExploreView({
  initialSection,
  onSectionHandled,
  onOpenProfile,
  onStartChat,
  onSharePostToMessage,
  onOpenReels,
  onOpenCommunity,
  onOpenUniverse,
  onOpenMusic,
}: NexoraExploreViewProps) {
  const {
    user,
    profilesList,
    profilesMap,
    friendRequests,
    onlineUids,
    getFriendUids,
    getMutualFriendUids,
    getFriendshipStatus,
    sendFriendRequest,
    cancelFriendRequest,
    acceptFriendRequest,
    rejectFriendRequest,
    removeFriend,
    showToast,
  } = useNexora();

  const myUid = user?.uid || '';
  const [filter, setFilter] = useState<ExploreFilterTab>(initialSection || 'all');
  const [globalInitialTab, setGlobalInitialTab] = useState<GlobalTabId>('weather');
  const [qText, setQText] = useState('');
  const [postSort, setPostSort] = useState<'trending' | 'newest'>('trending');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [dateRange, setDateRange] = useState<'all' | '24h' | '7d' | '30d'>('all');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'photo' | 'video_reel' | 'text'>('all');
  const [locationFilter, setLocationFilter] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('nexora_recent_searches');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 6) : [];
    } catch {
      return [];
    }
  });

  const [posts, setPosts] = useState<PostDoc[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postsVisibleCount, setPostsVisibleCount] = useState(12);
  const [communities, setCommunities] = useState<CommunityDoc[]>([]);
  const [joinedCommunityIds, setJoinedCommunityIds] = useState<Set<string>>(new Set());
  const [joiningCommunityId, setJoiningCommunityId] = useState<string | null>(null);

  const [sportsMatches, setSportsMatches] = useState<SportsMatch[]>([]);
  const [sportsLeagueName, setSportsLeagueName] = useState('Football');
  const [sportsNotice, setSportsNotice] = useState<string | null>(null);
  const [sportsLoading, setSportsLoading] = useState(false);

  useEffect(() => {
    if (initialSection) {
      setFilter(initialSection);
      onSectionHandled?.();
    }
  }, [initialSection, onSectionHandled]);

  // Real Firestore public posts (Trending Posts, Trending Reels, Popular Hashtags, Creators, Discover New Content)
  useEffect(() => {
    if (!myUid) return;
    setPostsLoading(true);
    const unsub = onSnapshot(
      query(
        collection(db, 'posts'),
        where('isDraft', '==', false),
        where('privacy', '==', 'public'),
        limit(120)
      ),
      (snap) => {
        setPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) })));
        setPostsLoading(false);
      },
      (err) => {
        setPostsLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'posts');
      }
    );
    return unsub;
  }, [myUid]);

  // Real Firestore communities
  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'communities'), where('privacy', 'in', ['public', 'private']), limit(60)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityDoc, 'id'>) }));
        list.sort((a, b) => (b.membersCount || 0) - (a.membersCount || 0));
        setCommunities(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'communities')
    );
    return unsub;
  }, [myUid]);

  const communityIdsKey = communities.map((c) => `${c.id}:${c.creatorUid}`).join(',');

  // Resolve existing community memberships so Join does not overwrite an already-joined member doc
  useEffect(() => {
    if (!myUid || communities.length === 0) return;
    let cancelled = false;
    Promise.all(
      communities.map(async (c) => {
        if (c.creatorUid === myUid) return c.id;
        try {
          const snap = await getDoc(doc(db, 'communities', c.id, 'members', myUid));
          return snap.exists() ? c.id : null;
        } catch {
          return null;
        }
      })
    ).then((ids) => {
      if (cancelled) return;
      const next = new Set<string>();
      for (const id of ids) {
        if (id) next.add(id);
      }
      setJoinedCommunityIds(next);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityIdsKey, myUid]);

  // Live Football Sports Hub preview from real ESPN proxy
  useEffect(() => {
    if (!myUid) return;
    let cancelled = false;
    setSportsLoading(true);
    fetchSportsScoreboard('football', 'eng.1')
      .then((res) => {
        if (cancelled) return;
        setSportsMatches((res.matches || []).slice(0, 6));
        setSportsLeagueName(res.leagueName || 'Football');
        setSportsNotice(res.notice || null);
      })
      .catch(() => {
        if (!cancelled) {
          setSportsNotice('Live sports scores are temporarily unavailable.');
        }
      })
      .finally(() => {
        if (!cancelled) setSportsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [myUid]);

  const incomingRequests = useMemo(
    () => friendRequests.filter((r) => r.toUid === myUid && r.status === 'pending'),
    [friendRequests, myUid]
  );

  const term = qText.trim().toLowerCase();
  const locTerm = locationFilter.trim().toLowerCase();
  const cutoffMs = useMemo(() => {
    if (dateRange === '24h') return Date.now() - 86_400_000;
    if (dateRange === '7d') return Date.now() - 7 * 86_400_000;
    if (dateRange === '30d') return Date.now() - 30 * 86_400_000;
    return 0;
  }, [dateRange]);

  const activeFiltersCount =
    (dateRange !== 'all' ? 1 : 0) +
    (mediaFilter !== 'all' ? 1 : 0) +
    (locTerm ? 1 : 0) +
    (verifiedOnly ? 1 : 0);

  const saveRecentSearch = (rawQuery: string) => {
    const clean = rawQuery.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem('nexora_recent_searches', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem('nexora_recent_searches');
    } catch {
      // ignore
    }
  };

  // Friend suggestions sorted by mutual friends count
  const friendSuggestions = useMemo(() => {
    return profilesList
      .filter((p) => p.uid !== myUid && getFriendshipStatus(p.uid) === 'NONE')
      .filter((p) => !verifiedOnly || p.isVerified)
      .filter((p) => !locTerm || (p.location || '').toLowerCase().includes(locTerm) || (p.hometown || '').toLowerCase().includes(locTerm))
      .filter(
        (p) =>
          !term ||
          p.displayName.toLowerCase().includes(term) ||
          p.username.toLowerCase().includes(term) ||
          (p.location || '').toLowerCase().includes(term)
      )
      .sort((a, b) => getMutualFriendUids(b.uid).length - getMutualFriendUids(a.uid).length);
  }, [getFriendshipStatus, getMutualFriendUids, locTerm, myUid, profilesList, term, verifiedOnly]);

  // Search People across all real members
  const matchedPeople = useMemo(() => {
    return profilesList
      .filter((p) => p.uid !== myUid)
      .filter((p) => !verifiedOnly || p.isVerified)
      .filter((p) => !locTerm || (p.location || '').toLowerCase().includes(locTerm) || (p.hometown || '').toLowerCase().includes(locTerm))
      .filter(
        (p) =>
          !term ||
          p.displayName.toLowerCase().includes(term) ||
          p.username.toLowerCase().includes(term) ||
          (p.bio || '').toLowerCase().includes(term) ||
          (p.location || '').toLowerCase().includes(term) ||
          (p.interests || []).some((it) => it.toLowerCase().includes(term))
      );
  }, [locTerm, myUid, profilesList, term, verifiedOnly]);

  // Creator stats computed from real posts + verified status
  const creatorStatsByUid = useMemo(() => {
    const map = new Map<string, { postsCount: number; totalLikes: number }>();
    for (const p of posts) {
      const prev = map.get(p.authorUid) || { postsCount: 0, totalLikes: 0 };
      prev.postsCount += 1;
      prev.totalLikes += p.likesCount || 0;
      map.set(p.authorUid, prev);
    }
    return map;
  }, [posts]);

  const discoverCreators = useMemo(() => {
    return profilesList
      .filter((p) => p.uid !== myUid)
      .filter((p) => !verifiedOnly || p.isVerified)
      .filter((p) => !locTerm || (p.location || '').toLowerCase().includes(locTerm) || (p.hometown || '').toLowerCase().includes(locTerm))
      .filter((p) => {
        const stats = creatorStatsByUid.get(p.uid);
        return p.isVerified || (stats?.postsCount || 0) > 0 || (p.friendsCount || 0) > 0;
      })
      .filter(
        (p) =>
          !term ||
          p.displayName.toLowerCase().includes(term) ||
          p.username.toLowerCase().includes(term) ||
          (p.bio || '').toLowerCase().includes(term)
      )
      .sort((a, b) => {
        const aScore =
          (a.isVerified ? 50 : 0) +
          (creatorStatsByUid.get(a.uid)?.totalLikes || 0) +
          (creatorStatsByUid.get(a.uid)?.postsCount || 0) * 5 +
          (a.friendsCount || 0);
        const bScore =
          (b.isVerified ? 50 : 0) +
          (creatorStatsByUid.get(b.uid)?.totalLikes || 0) +
          (creatorStatsByUid.get(b.uid)?.postsCount || 0) * 5 +
          (b.friendsCount || 0);
        return bScore - aScore;
      });
  }, [creatorStatsByUid, locTerm, myUid, profilesList, term, verifiedOnly]);

  // Matched public posts (Trending + Newest + Advanced Filters)
  const matchedPosts = useMemo(() => {
    const filtered = posts.filter((p) => {
      const author = profilesMap[p.authorUid];
      if (verifiedOnly && !author?.isVerified) return false;
      if (cutoffMs > 0) {
        const ms = getCreatedMs(p.createdAt);
        if (ms > 0 && ms < cutoffMs) return false;
      }
      if (mediaFilter === 'photo' && p.kind !== 'photo') return false;
      if (mediaFilter === 'video_reel' && p.kind !== 'video' && p.kind !== 'reel') return false;
      if (mediaFilter === 'text' && p.kind !== 'text') return false;
      if (locTerm) {
        const postLoc = `${p.location || ''} ${author?.location || ''}`.toLowerCase();
        if (!postLoc.includes(locTerm)) return false;
      }
      if (!term) return true;
      return (
        p.caption.toLowerCase().includes(term) ||
        (p.location || '').toLowerCase().includes(term) ||
        (p.hashtags || []).some((h) => h.toLowerCase().includes(term)) ||
        (author?.displayName || '').toLowerCase().includes(term) ||
        (author?.username || '').toLowerCase().includes(term)
      );
    });
    return [...filtered].sort((a, b) => {
      if (postSort === 'newest') {
        return getCreatedMs(b.createdAt) - getCreatedMs(a.createdAt);
      }
      const diff = getEngagementScore(b) - getEngagementScore(a);
      return diff !== 0 ? diff : getCreatedMs(b.createdAt) - getCreatedMs(a.createdAt);
    });
  }, [cutoffMs, locTerm, mediaFilter, postSort, posts, profilesMap, term, verifiedOnly]);

  // Trending Reels & Video content
  const trendingReels = useMemo(() => {
    return matchedPosts.filter(
      (p) => (p.kind === 'reel' || p.kind === 'video') && (p.mediaUrls?.length || 0) > 0
    );
  }, [matchedPosts]);

  // Fresh text/photo posts for Discover New Content
  const newestDiscoverPosts = useMemo(() => {
    return [...matchedPosts].sort((a, b) => getCreatedMs(b.createdAt) - getCreatedMs(a.createdAt));
  }, [matchedPosts]);

  // Popular Hashtags derived live from public posts
  const topHashtags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of posts) {
      for (const tag of p.hashtags || []) {
        const clean = tag.startsWith('#') ? tag : `#${tag}`;
        const key = clean.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .filter(([tag]) => !term || tag.includes(term))
      .sort((a, b) => b[1] - a[1]);
  }, [posts, term]);

  // Matched Communities
  const matchedCommunities = useMemo(() => {
    return communities.filter(
      (c) =>
        (!term ||
          c.name.toLowerCase().includes(term) ||
          c.description.toLowerCase().includes(term) ||
          c.category.toLowerCase().includes(term)) &&
        (!locTerm || c.description.toLowerCase().includes(locTerm) || c.name.toLowerCase().includes(locTerm))
    );
  }, [communities, locTerm, term]);

  // World Discovery Regional Hubs computed from real profiles & posts
  const worldRegions = useMemo(() => {
    const defs = [
      { id: 'nepal', label: 'Nepal & Himalayas', queryTerm: 'nepal', keywords: ['nepal', 'kathmandu', 'pokhara', 'achham', 'lalitpur'] },
      { id: 'south_asia', label: 'South Asia', queryTerm: 'india', keywords: ['india', 'delhi', 'mumbai', 'bangalore', 'dhaka', 'colombo'] },
      { id: 'americas', label: 'Americas', queryTerm: 'usa', keywords: ['usa', 'united states', 'canada', 'new york', 'california', 'brazil'] },
      { id: 'europe', label: 'Europe', queryTerm: 'europe', keywords: ['uk', 'london', 'germany', 'france', 'europe', 'spain'] },
      { id: 'east_asia', label: 'East Asia & Pacific', queryTerm: 'japan', keywords: ['japan', 'tokyo', 'korea', 'seoul', 'singapore', 'australia'] },
    ];
    return defs.map((reg) => {
      const members = profilesList.filter((p) => {
        const loc = `${p.location || ''} ${p.hometown || ''}`.toLowerCase();
        return reg.keywords.some((kw) => loc.includes(kw));
      }).length;
      const regionPosts = posts.filter((p) => {
        const loc = `${p.location || ''} ${profilesMap[p.authorUid]?.location || ''}`.toLowerCase();
        return reg.keywords.some((kw) => loc.includes(kw));
      }).length;
      return { ...reg, members, regionPosts };
    });
  }, [posts, profilesList, profilesMap]);

  // Matched Sports Fixtures
  const matchedSports = useMemo(() => {
    if (!term) return sportsMatches;
    return sportsMatches.filter(
      (m) =>
        m.name.toLowerCase().includes(term) ||
        m.home.name.toLowerCase().includes(term) ||
        m.away.name.toLowerCase().includes(term) ||
        m.statusDetail.toLowerCase().includes(term)
    );
  }, [sportsMatches, term]);

  const handleQuickJoinCommunity = async (c: CommunityDoc) => {
    if (!myUid || joiningCommunityId === c.id) return;
    if (c.privacy !== 'public') {
      onOpenCommunity(c.id);
      return;
    }
    setJoiningCommunityId(c.id);
    const memberRef = doc(db, 'communities', c.id, 'members', myUid);
    try {
      const existingMember = await getDoc(memberRef);
      if (existingMember.exists()) {
        setJoinedCommunityIds((prev) => {
          const next = new Set(prev);
          next.add(c.id);
          return next;
        });
        showToast(`You are already a member of ${c.name}.`, 'info');
        return;
      }
      await setDoc(memberRef, {
        uid: myUid,
        role: 'member',
        joinedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'communities', c.id), { membersCount: increment(1) });
      setJoinedCommunityIds((prev) => {
        const next = new Set(prev);
        next.add(c.id);
        return next;
      });
      showToast(`Joined ${c.name}!`, 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.WRITE, `communities/${c.id}/members/${myUid}`);
    } finally {
      setJoiningCommunityId(null);
    }
  };

  const openGlobalModule = (tabId: GlobalTabId) => {
    setGlobalInitialTab(tabId);
    setFilter('global');
  };

  const renderFriendshipAction = (targetUid: string) => {
    const st = getFriendshipStatus(targetUid);
    if (st === 'NONE') {
      return (
        <button
          type="button"
          onClick={() => sendFriendRequest(targetUid)}
          className="min-h-[36px] px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap hover:opacity-95"
        >
          <UserPlus className="w-3.5 h-3.5" /> Add Friend
        </button>
      );
    }
    if (st === 'REQUEST_SENT') {
      return (
        <button
          type="button"
          onClick={() => cancelFriendRequest(targetUid)}
          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
        >
          Cancel Request
        </button>
      );
    }
    if (st === 'REQUEST_RECEIVED') {
      return (
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => acceptFriendRequest(targetUid)}
            className="min-h-[36px] px-2.5 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold whitespace-nowrap"
          >
            Accept
          </button>
          <button
            type="button"
            onClick={() => rejectFriendRequest(targetUid)}
            className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold whitespace-nowrap"
          >
            Reject
          </button>
        </div>
      );
    }
    if (st === 'FRIENDS') {
      return (
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onStartChat(targetUid)}
            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-purple-600/10 text-purple-700 dark:text-purple-300 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5" /> Message
          </button>
          <button
            type="button"
            onClick={() => removeFriend(targetUid)}
            className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-red-500 whitespace-nowrap"
          >
            Unfriend
          </button>
        </div>
      );
    }
    return null;
  };

  const renderPersonCard = (p: Profile, subtitleExtra?: string) => {
    const mutuals = getMutualFriendUids(p.uid);
    const mutualText =
      mutuals.length === 0
        ? 'No mutual friends yet'
        : `${mutuals.length} mutual friend${mutuals.length === 1 ? '' : 's'}`;

    return (
      <div
        key={p.uid}
        className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 flex flex-wrap items-center justify-between gap-2.5 min-w-0"
      >
        <button
          type="button"
          onClick={() => onOpenProfile(p.uid)}
          className="flex items-center gap-3 min-w-0 text-left flex-1 basis-[180px] cursor-pointer touch-manipulation"
        >
          <Avatar src={p.photoURL} name={p.displayName} size="md" showStatus isOnline={onlineUids.has(p.uid)} />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-950 dark:text-white truncate flex items-center gap-1">
              <span className="truncate">{p.displayName}</span>
              {p.isVerified && <VerifiedBadge className="w-3.5 h-3.5 shrink-0" />}
            </p>
            <p className="text-xs text-zinc-500 truncate">
              @{p.username} · {mutualText}
            </p>
            {(subtitleExtra || p.location) && (
              <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                {subtitleExtra || p.location}
              </p>
            )}
          </div>
        </button>
        <div className="shrink-0">{renderFriendshipAction(p.uid)}</div>
      </div>
    );
  };

  const filterTabs: Array<{
    id: ExploreFilterTab;
    label: string;
    icon: typeof Compass;
    badge?: number;
  }> = [
    { id: 'all', label: 'All Explore', icon: Compass },
    { id: 'friends', label: 'Friends', icon: Users, badge: incomingRequests.length },
    { id: 'global', label: 'Global Explore', icon: Globe },
    { id: 'people', label: 'People', icon: UserPlus },
    { id: 'creators', label: 'Creators', icon: Sparkles },
    { id: 'posts', label: 'Trending Posts', icon: Flame },
    { id: 'reels', label: 'Trending Reels', icon: Film },
    { id: 'hashtags', label: 'Hashtags', icon: Hash },
    { id: 'communities', label: 'Communities', icon: Users },
    { id: 'sports', label: 'Sports Hub', icon: Trophy },
  ];

  return (
    <div className="max-w-5xl mx-auto w-full space-y-5">
      {/* Header + Quick Shortcuts */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-zinc-950 dark:text-white flex items-center gap-2">
            <Compass className="w-6 h-6 text-purple-600 dark:text-pink-400 shrink-0" />
            <span>NEXORA Explore</span>
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Friends, Global Explore, people, trending posts, reels, hashtags, communities, creators &amp; live sports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenUniverse}
            className="min-h-[40px] px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 whitespace-nowrap cursor-pointer"
          >
            <Orbit className="w-3.5 h-3.5" /> Open Universe
          </button>
          <button
            type="button"
            onClick={onOpenMusic}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#131622] text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
          >
            Music Library
          </button>
        </div>
      </div>

      {/* Unified Search Input + Advanced Search Controls */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveRecentSearch(qText);
              }}
              placeholder="Search people, friends, posts, reels, #hashtags, communities, sports…"
              className="w-full pl-11 pr-10 py-3 rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            {qText && (
              <button
                type="button"
                onClick={() => setQText('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            className={`min-h-[46px] px-3.5 rounded-2xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
              advancedOpen || activeFiltersCount > 0
                ? 'border-purple-600 bg-purple-600/10 text-purple-700 dark:text-pink-300'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131622] text-zinc-700 dark:text-zinc-200'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">Filters</span>
            {activeFiltersCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-purple-600 text-white font-mono text-[10px]">
                {activeFiltersCount}
              </span>
            )}
          </button>
        </div>

        {recentSearches.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400 mr-1">
              <Clock className="w-3 h-3" /> Recent:
            </span>
            {recentSearches.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setQText(item)}
                className="px-2.5 py-1 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:border-purple-500 cursor-pointer"
              >
                {item}
              </button>
            ))}
            <button
              type="button"
              onClick={clearRecentSearches}
              className="text-[11px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 ml-1 cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}

        {advancedOpen && (
          <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="block">
                <span className="text-[11px] font-semibold text-zinc-500">Time Range</span>
                <select
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value as typeof dateRange)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 font-semibold"
                >
                  <option value="all">Any Time</option>
                  <option value="24h">Last 24 Hours</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] font-semibold text-zinc-500">Media Format</span>
                <select
                  value={mediaFilter}
                  onChange={(e) => setMediaFilter(e.target.value as typeof mediaFilter)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 font-semibold"
                >
                  <option value="all">All Formats</option>
                  <option value="photo">Photos Only</option>
                  <option value="video_reel">Videos &amp; Reels</option>
                  <option value="text">Text Posts</option>
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] font-semibold text-zinc-500">Location / Country</span>
                <input
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  placeholder="e.g. Nepal, Tokyo, USA"
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                />
              </label>

              <div className="flex flex-col justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer pt-5">
                  <input
                    type="checkbox"
                    checked={verifiedOnly}
                    onChange={(e) => setVerifiedOnly(e.target.checked)}
                    className="w-4 h-4 accent-purple-600"
                  />
                  <span className="font-semibold text-zinc-700 dark:text-zinc-200">Verified Creators Only</span>
                </label>
                {activeFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateRange('all');
                      setMediaFilter('all');
                      setLocationFilter('');
                      setVerifiedOnly(false);
                    }}
                    className="text-left text-[11px] font-semibold text-pink-600 hover:underline cursor-pointer"
                  >
                    Reset all filters
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-zinc-100 dark:border-zinc-800">
              <span className="text-[11px] text-zinc-500 mr-1">Quick Regions:</span>
              {['', 'Nepal', 'India', 'USA', 'UK', 'Japan'].map((region) => (
                <button
                  key={region || 'all'}
                  type="button"
                  onClick={() => setLocationFilter(region)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    locationFilter.toLowerCase() === region.toLowerCase()
                      ? 'bg-purple-600 text-white'
                      : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {region || 'Global'}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Horizontal Filter Tabs (Zero multi-line wrapping) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {filterTabs.map((t) => {
          const Icon = t.icon;
          const active = filter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white shadow-sm'
                  : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-purple-400/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
              {t.badge ? (
                <span
                  className={`font-mono text-[10px] tabular-nums px-1.5 py-0.5 rounded-md ${
                    active ? 'bg-white/25 text-white' : 'bg-pink-500/15 text-pink-600 dark:text-pink-400'
                  }`}
                >
                  {t.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* ================= FOCUSED SUB-HUBS ================= */}
      {filter === 'friends' && (
        <FriendsView onOpenProfile={onOpenProfile} onStartChat={onStartChat} />
      )}

      {filter === 'global' && (
        <Suspense
          fallback={
            <div className="py-16 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
            </div>
          }
        >
          <GlobalExploreView
            currentUid={myUid}
            friendUids={getFriendUids(myUid)}
            profilesMap={profilesMap}
            initialTab={globalInitialTab}
          />
        </Suspense>
      )}

      {filter === 'sports' && <LiveScoreCenterScreen />}

      {filter === 'people' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              Search People ({matchedPeople.length})
            </h2>
            <button
              type="button"
              onClick={() => setFilter('friends')}
              className="text-xs font-semibold text-purple-600 dark:text-pink-400 hover:underline cursor-pointer"
            >
              Manage Friends &amp; Requests →
            </button>
          </div>
          {matchedPeople.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
              No registered NEXORA members match your search.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {matchedPeople.map((p) => renderPersonCard(p))}
            </div>
          )}
        </section>
      )}

      {filter === 'creators' && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
            Discover Creators ({discoverCreators.length})
          </h2>
          {discoverCreators.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
              No matching creators found.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {discoverCreators.map((p) => {
                const st = creatorStatsByUid.get(p.uid);
                const creatorMeta = `${st?.postsCount || 0} public posts · ${st?.totalLikes || 0} likes`;
                return renderPersonCard(p, creatorMeta);
              })}
            </div>
          )}
        </section>
      )}

      {filter === 'posts' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              {postSort === 'trending' ? 'Trending Posts' : 'Discover New Content'} ({matchedPosts.length})
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPostSort('trending')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  postSort === 'trending'
                    ? 'bg-purple-600 text-white'
                    : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                Trending
              </button>
              <button
                type="button"
                onClick={() => setPostSort('newest')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  postSort === 'newest'
                    ? 'bg-purple-600 text-white'
                    : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                Newest
              </button>
            </div>
          </div>
          {postsLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
            </div>
          ) : matchedPosts.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
              No public posts match your filter yet.
            </div>
          ) : (
            <div className="space-y-4">
              {matchedPosts.slice(0, postsVisibleCount).map((p) => (
                <PostCard
                  key={p.id}
                  post={p}
                  onOpenProfile={onOpenProfile}
                  onShareToMessage={onSharePostToMessage}
                />
              ))}
              {matchedPosts.length > postsVisibleCount && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setPostsVisibleCount((c) => c + 12)}
                    className="px-5 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  >
                    Load more posts ({matchedPosts.length - postsVisibleCount} more)
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {filter === 'reels' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              Trending Reels &amp; Videos ({trendingReels.length})
            </h2>
            <button
              type="button"
              onClick={onOpenReels}
              className="text-xs font-semibold text-purple-600 dark:text-pink-400 hover:underline cursor-pointer"
            >
              Open Full Reels Player →
            </button>
          </div>
          {trendingReels.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
              No public reels or video posts match your search yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {trendingReels.map((reel) => {
                const author = profilesMap[reel.authorUid];
                const videoSrc = reel.mediaUrls[0];
                return (
                  <div
                    key={reel.id}
                    className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-[9/12] bg-zinc-950">
                      {videoSrc && isSafeUrl(videoSrc) ? (
                        <video
                          src={videoSrc}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-zinc-500">
                          <Play className="w-8 h-8" />
                        </div>
                      )}
                    </div>
                    <div className="p-3 space-y-2">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(reel.authorUid)}
                        className="flex items-center gap-2 text-left w-full cursor-pointer"
                      >
                        <Avatar src={author?.photoURL} name={author?.displayName} size="xs" />
                        <span className="text-xs font-semibold truncate text-zinc-900 dark:text-white">
                          {author?.displayName || 'Creator'}
                        </span>
                        {author?.isVerified && <VerifiedBadge className="w-3 h-3 shrink-0" />}
                      </button>
                      {reel.caption && (
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2">{reel.caption}</p>
                      )}
                      <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-1">
                        <span className="inline-flex items-center gap-3 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Heart className="w-3.5 h-3.5 text-pink-500" /> {reel.likesCount || 0}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle className="w-3.5 h-3.5" /> {reel.commentsCount || 0}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={onOpenReels}
                          className="text-purple-600 dark:text-pink-400 font-semibold hover:underline cursor-pointer"
                        >
                          Watch in Reels
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {filter === 'hashtags' && (
        <section className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
            Popular Hashtags ({topHashtags.length})
          </h2>
          {topHashtags.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No hashtags posted yet. Add #hashtags to your posts or reels to surface them here.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {topHashtags.map(([tag, count]) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    setQText(tag);
                    setFilter('posts');
                  }}
                  className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800 hover:border-purple-500/40 flex items-center justify-between text-left transition-colors cursor-pointer"
                >
                  <span className="text-sm font-semibold text-purple-600 dark:text-pink-400 truncate">{tag}</span>
                  <span className="text-xs font-mono tabular-nums text-zinc-500 shrink-0">
                    {count} {count === 1 ? 'post' : 'posts'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {filter === 'communities' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              NEXORA Communities ({matchedCommunities.length})
            </h2>
            <button
              type="button"
              onClick={() => onOpenCommunity()}
              className="text-xs font-semibold text-purple-600 dark:text-pink-400 hover:underline cursor-pointer"
            >
              Create or Manage Groups →
            </button>
          </div>
          {matchedCommunities.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
              No communities match your search yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {matchedCommunities.map((c) => {
                const isJoined = joinedCommunityIds.has(c.id) || c.creatorUid === myUid;
                return (
                  <div
                    key={c.id}
                    className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenCommunity(c.id)}
                      className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-2xl nexora-gradient text-white flex items-center justify-center font-display font-bold text-sm shrink-0 overflow-hidden">
                        {c.photoURL && isSafeUrl(c.photoURL) ? (
                          <img src={c.photoURL} alt={c.name} className="w-full h-full object-cover" />
                        ) : (
                          c.name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-950 dark:text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{c.name}</span>
                          {c.privacy === 'private' && <Lock className="w-3 h-3 text-zinc-400 shrink-0" />}
                        </p>
                        <p className="text-xs text-zinc-500 truncate">
                          {c.category} · <span className="tabular-nums">{c.membersCount || 1} members</span>
                        </p>
                        {c.description && (
                          <p className="text-[11px] text-zinc-400 truncate mt-0.5">{c.description}</p>
                        )}
                      </div>
                    </button>
                    <div className="shrink-0 flex items-center gap-1.5">
                      {c.privacy === 'public' && !isJoined ? (
                        <button
                          type="button"
                          disabled={joiningCommunityId === c.id}
                          onClick={() => void handleQuickJoinCommunity(c)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {joiningCommunityId === c.id ? 'Joining…' : 'Join'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenCommunity(c.id)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          {isJoined ? 'Open' : 'View'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ================= UNIFIED ALL EXPLORE DASHBOARD ================= */}
      {filter === 'all' && (
        <div className="space-y-7">
          {/* 1. NEXORA World Discovery & Global Explore */}
          <section className="rounded-3xl bg-gradient-to-r from-purple-700 via-pink-600 to-orange-500 p-5 text-white shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-white/85 inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" /> NEXORA World Discovery
                </p>
                <h2 className="text-lg sm:text-xl font-display font-bold mt-0.5">
                  3D Earth, Global Weather, World News, Earth Alerts &amp; Regional Hubs
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFilter('global')}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-white text-zinc-950 text-xs font-bold inline-flex items-center gap-1 hover:bg-white/90 cursor-pointer"
              >
                Open World Explore <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'weather' as GlobalTabId, label: 'Global Weather', Icon: CloudSun },
                { id: 'earth' as GlobalTabId, label: '3D Earth Globe', Icon: Globe },
                { id: 'news' as GlobalTabId, label: 'World News', Icon: Newspaper },
                { id: 'alerts' as GlobalTabId, label: 'Earth Alerts', Icon: AlertTriangle },
              ].map((item) => {
                const Icon = item.Icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openGlobalModule(item.id)}
                    className="min-h-[44px] px-3 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur-xs text-xs font-semibold flex items-center gap-2 text-left transition-colors cursor-pointer"
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Regional Discovery Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
              {worldRegions.map((reg) => {
                const isSelected = locTerm === reg.queryTerm;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => {
                      setLocationFilter(isSelected ? '' : reg.queryTerm);
                      setAdvancedOpen(true);
                    }}
                    className={`rounded-2xl p-2.5 text-left transition-colors cursor-pointer border ${
                      isSelected
                        ? 'bg-white text-zinc-950 border-white'
                        : 'bg-black/20 hover:bg-black/30 text-white border-white/15'
                    }`}
                  >
                    <p className="text-xs font-bold truncate">{reg.label}</p>
                    <p className={`text-[10px] font-mono mt-0.5 ${isSelected ? 'text-zinc-600' : 'text-white/80'}`}>
                      {reg.members} members · {reg.regionPosts} posts
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Friend Requests + Friend Suggestions + Mutual Friends */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                  <Users className="w-4.5 h-4.5 text-purple-600 dark:text-pink-400" />
                  <span>Friends, Requests &amp; Mutual Suggestions</span>
                </h2>
                <p className="text-xs text-zinc-500">
                  Accept requests, add friends, and discover mutual connections.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFilter('friends')}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-purple-600/10 text-purple-700 dark:text-pink-300 text-xs font-semibold hover:bg-purple-600/20 whitespace-nowrap cursor-pointer"
              >
                Open Friends Hub
              </button>
            </div>

            {incomingRequests.length > 0 && (
              <div className="rounded-2xl bg-purple-600/5 dark:bg-pink-500/10 border border-purple-500/25 p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-purple-700 dark:text-pink-300 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" />
                  Pending Friend Requests ({incomingRequests.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {incomingRequests.slice(0, 4).map((req) => {
                    const sender = profilesMap[req.fromUid];
                    const mutuals = getMutualFriendUids(req.fromUid);
                    return (
                      <div
                        key={req.id}
                        className="rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3 flex flex-wrap items-center justify-between gap-2.5 min-w-0"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProfile(req.fromUid)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 basis-[170px] text-left cursor-pointer touch-manipulation"
                        >
                          <Avatar
                            src={sender?.photoURL}
                            name={sender?.displayName}
                            size="sm"
                            showStatus
                            isOnline={onlineUids.has(req.fromUid)}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{sender?.displayName || 'Member'}</p>
                            <p className="text-[11px] text-zinc-500 truncate">
                              {mutuals.length} mutual friend{mutuals.length === 1 ? '' : 's'}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => acceptFriendRequest(req.fromUid)}
                            className="min-h-[34px] px-2.5 rounded-lg nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectFriendRequest(req.fromUid)}
                            className="min-h-[34px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {friendSuggestions.length === 0 && matchedPeople.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 text-center text-xs text-zinc-500">
                All registered NEXORA accounts are already in your network or match filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(friendSuggestions.length > 0 ? friendSuggestions : matchedPeople)
                  .slice(0, 6)
                  .map((p) => renderPersonCard(p))}
              </div>
            )}
          </section>

          {/* 3. Popular Hashtags */}
          <section className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                <Hash className="w-4 h-4 text-pink-500" />
                <span>Popular Hashtags</span>
              </h2>
              <button
                type="button"
                onClick={() => setFilter('hashtags')}
                className="text-xs font-semibold text-purple-600 dark:text-pink-400 hover:underline cursor-pointer"
              >
                See all →
              </button>
            </div>
            {topHashtags.length === 0 ? (
              <p className="text-xs text-zinc-500">No hashtags trending yet. Use #tags in posts or reels.</p>
            ) : (
              <div className="flex flex-wrap gap-3 text-sm">
                {topHashtags.slice(0, 12).map(([tag, count]) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setQText(tag)}
                    className="text-purple-600 dark:text-pink-400 hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{tag}</span>
                    <span className="text-xs font-mono tabular-nums text-zinc-400">({count})</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 4. Discover Creators */}
          {discoverCreators.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-display font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4.5 h-4.5 text-orange-500" />
                  <span>Discover Creators</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setFilter('creators')}
                  className="text-xs font-semibold text-purple-600 dark:text-pink-400 hover:underline cursor-pointer"
                >
                  View all →
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {discoverCreators.slice(0, 4).map((p) => {
                  const st = creatorStatsByUid.get(p.uid);
                  return renderPersonCard(
                    p,
                    `${st?.postsCount || 0} public posts · ${st?.totalLikes || 0} likes`
                  );
                })}
              </div>
            </section>
          )}

          {/* 5. Trending Reels */}
          {trendingReels.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-display font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                  <Film className="w-4.5 h-4.5 text-pink-500" />
                  <span>Trending Reels</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setFilter('reels')}
                  className="text-xs font-semibold text-purple-600 dark:text-pink-400 hover:underline cursor-pointer"
                >
                  Browse reels →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {trendingReels.slice(0, 4).map((reel) => {
                  const author = profilesMap[reel.authorUid];
                  return (
                    <button
                      type="button"
                      key={reel.id}
                      onClick={onOpenReels}
                      className="group cursor-pointer touch-manipulation text-left w-full rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-200 dark:border-zinc-800 relative aspect-[9/14]"
                    >
                      {reel.mediaUrls[0] && isSafeUrl(reel.mediaUrls[0]) && (
                        <video
                          src={reel.mediaUrls[0]}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-300"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent p-3 flex flex-col justify-between">
                        <span className="self-end w-7 h-7 rounded-full bg-black/50 text-white flex items-center justify-center">
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </span>
                        <div className="text-white">
                          <p className="text-xs font-semibold truncate">{author?.displayName || 'Creator'}</p>
                          <p className="text-[11px] text-white/80 line-clamp-1">{reel.caption || 'Watch reel'}</p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 6. NEXORA Communities */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-display font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                <Users className="w-4.5 h-4.5 text-purple-600" />
                <span>NEXORA Communities</span>
              </h2>
              <button
                type="button"
                onClick={() => setFilter('communities')}
                className="text-xs font-semibold text-purple-600 dark:text-pink-400 hover:underline cursor-pointer"
              >
                All communities →
              </button>
            </div>
            {matchedCommunities.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 flex items-center justify-between gap-3">
                <p className="text-xs text-zinc-500">No public communities created yet.</p>
                <button
                  type="button"
                  onClick={() => onOpenCommunity()}
                  className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  Create Community
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {matchedCommunities.slice(0, 4).map((c) => {
                  const isJoined = joinedCommunityIds.has(c.id) || c.creatorUid === myUid;
                  return (
                    <div
                      key={c.id}
                      className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 flex flex-wrap items-center justify-between gap-2.5 min-w-0"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenCommunity(c.id)}
                        className="flex items-center gap-3 min-w-0 text-left flex-1 basis-[180px] cursor-pointer touch-manipulation"
                      >
                        <div className="w-11 h-11 rounded-xl nexora-gradient text-white flex items-center justify-center font-display font-bold text-xs shrink-0 overflow-hidden">
                          {c.photoURL && isSafeUrl(c.photoURL) ? (
                            <img src={c.photoURL} alt={c.name} className="w-full h-full object-cover" />
                          ) : (
                            c.name.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{c.name}</p>
                          <p className="text-xs text-zinc-500 truncate">
                            {c.category} · <span className="tabular-nums">{c.membersCount || 1} members</span>
                          </p>
                        </div>
                      </button>
                      {c.privacy === 'public' && !isJoined ? (
                        <button
                          type="button"
                          disabled={joiningCommunityId === c.id}
                          onClick={() => void handleQuickJoinCommunity(c)}
                          className="min-h-[34px] px-3 rounded-xl nexora-gradient text-white text-xs font-semibold cursor-pointer"
                        >
                          Join
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenCommunity(c.id)}
                          className="min-h-[34px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                        >
                          Open
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 7. Sports Hub Live Preview */}
          <section className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                  <Trophy className="w-4.5 h-4.5 text-orange-500" />
                  <span>Sports Hub · {sportsLeagueName}</span>
                </h2>
                <p className="text-[11px] text-zinc-500">Live scores &amp; upcoming fixtures</p>
              </div>
              <button
                type="button"
                onClick={() => setFilter('sports')}
                className="min-h-[36px] px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Open Sports Hub
              </button>
            </div>
            {sportsLoading ? (
              <div className="py-6 flex items-center justify-center text-xs text-zinc-500 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-purple-600" /> Loading live fixtures…
              </div>
            ) : matchedSports.length === 0 ? (
              <p className="text-xs text-zinc-500 py-3">
                {sportsNotice || 'No active or matching fixtures right now. Open Sports Hub to switch leagues.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {matchedSports.slice(0, 4).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setFilter('sports')}
                    className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800 p-3.5 text-left hover:border-purple-500/40 transition-colors space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span
                        className={`font-bold ${
                          m.status === 'in'
                            ? 'text-pink-600 dark:text-pink-400'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {m.status === 'in' ? `LIVE · ${m.clock || m.statusDetail}` : m.statusDetail}
                      </span>
                      <span className="text-zinc-400 truncate max-w-[140px]">{m.venue}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="truncate">{m.home.name}</span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-white">
                        {m.home.score ?? '-'} : {m.away.score ?? '-'}
                      </span>
                      <span className="truncate text-right">{m.away.name}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 8. Trending Posts & Discover New Content */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                  <Flame className="w-4.5 h-4.5 text-orange-500" />
                  <span>{postSort === 'trending' ? 'Trending Posts' : 'Discover New Content'}</span>
                </h2>
                <p className="text-xs text-zinc-500">
                  Real public posts across NEXORA sorted by engagement or freshest uploads
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPostSort('trending')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    postSort === 'trending'
                      ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white'
                      : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  Trending
                </button>
                <button
                  type="button"
                  onClick={() => setPostSort('newest')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    postSort === 'newest'
                      ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white'
                      : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  Discover New Content
                </button>
              </div>
            </div>

            {postsLoading ? (
              <div className="py-10 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
              </div>
            ) : (postSort === 'trending' ? matchedPosts : newestDiscoverPosts).length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
                No matching public posts yet. Create a public post from Home to share with the community.
              </div>
            ) : (
              <div className="space-y-4">
                {(postSort === 'trending' ? matchedPosts : newestDiscoverPosts).slice(0, 12).map((p) => (
                  <PostCard
                    key={p.id}
                    post={p}
                    onOpenProfile={onOpenProfile}
                    onShareToMessage={onSharePostToMessage}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
