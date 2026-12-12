import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Bookmark,
  Download,
  Film,
  Flame,
  Hash,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Repeat2,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { computeUserAchievements } from '../lib/achievements';
import { useNexora } from '../context/NexoraContext';
import type { PostDoc } from '../types';

function toMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  return (ts as { toMillis?: () => number }).toMillis?.() || 0;
}

function escapeCsv(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

interface CreatorAnalyticsPanelProps {
  onOpenPostProfile?: (uid: string) => void;
}

export function CreatorAnalyticsPanel(_props: CreatorAnalyticsPanelProps) {
  const { user, myProfile, myPrivate, getFriendUids, notes, showToast } = useNexora();
  const myUid = user?.uid || '';

  const [myPosts, setMyPosts] = useState<PostDoc[]>([]);
  const [communitiesCount, setCommunitiesCount] = useState(0);
  const [milestonesCount, setMilestonesCount] = useState(0);
  const [storiesCount, setStoriesCount] = useState(0);
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const [sortMetric, setSortMetric] = useState<'engagement' | 'likes' | 'comments' | 'saves'>('engagement');

  useEffect(() => {
    if (!myUid) return;
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('authorUid', '==', myUid), limit(200)),
        (snap) => {
          setMyPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'stories'), where('authorUid', '==', myUid), limit(80)),
        (snap) => setStoriesCount(snap.size),
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'communities'), where('creatorUid', '==', myUid), limit(50)),
        (snap) => setCommunitiesCount(snap.size),
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'userVault', myUid, 'items'), where('kind', '==', 'life_milestone'), limit(80)),
        (snap) => setMilestonesCount(snap.size),
        () => {}
      )
    );

    return () => {
      for (const u of unsubs) u();
    };
  }, [myUid]);

  const published = useMemo(() => myPosts.filter((p) => !p.isDraft), [myPosts]);
  const drafts = useMemo(() => myPosts.filter((p) => p.isDraft), [myPosts]);
  const friendsCount = getFriendUids(myUid).length;

  const totals = useMemo(() => {
    let likes = 0;
    let comments = 0;
    let reposts = 0;
    let saves = 0;
    let reels = 0;
    let videos = 0;
    let photos = 0;
    let texts = 0;

    for (const p of published) {
      likes += p.likesCount || 0;
      comments += p.commentsCount || 0;
      reposts += p.repostsCount || 0;
      saves += p.savesCount || 0;
      if (p.kind === 'reel') reels += 1;
      else if (p.kind === 'video') videos += 1;
      else if (p.kind === 'photo') photos += 1;
      else texts += 1;
    }

    const interactions = likes + comments + reposts + saves;
    const avgPerPost = published.length > 0 ? interactions / published.length : 0;
    const engagementRatePct =
      published.length > 0
        ? Math.min(
            100,
            Math.round(((likes + comments * 2 + reposts * 2 + saves) / Math.max(1, published.length * Math.max(1, friendsCount + 1))) * 1000) / 10
          )
        : 0;

    return {
      likes,
      comments,
      reposts,
      saves,
      reels,
      videos,
      photos,
      texts,
      interactions,
      avgPerPost,
      engagementRatePct,
    };
  }, [friendsCount, published]);

  const activitySeries = useMemo(() => {
    const now = Date.now();
    const buckets: Array<{ label: string; posts: number; engagement: number }> = [];
    const dayMs = 86_400_000;

    if (rangeDays === 7) {
      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(now - i * dayMs);
        const start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        const end = start + dayMs;
        let postsCount = 0;
        let engagement = 0;
        for (const p of published) {
          const ms = toMs(p.createdAt);
          if (ms >= start && ms < end) {
            postsCount += 1;
            engagement += (p.likesCount || 0) + (p.commentsCount || 0) * 2 + (p.repostsCount || 0) * 2 + (p.savesCount || 0);
          }
        }
        buckets.push({
          label: d.toLocaleDateString(undefined, { weekday: 'short' }),
          posts: postsCount,
          engagement,
        });
      }
    } else {
      // 6 buckets of 5 days each across 30 days
      for (let b = 5; b >= 0; b -= 1) {
        const end = now - b * 5 * dayMs;
        const start = end - 5 * dayMs;
        const labelDate = new Date(end);
        let postsCount = 0;
        let engagement = 0;
        for (const p of published) {
          const ms = toMs(p.createdAt);
          if (ms >= start && ms < end) {
            postsCount += 1;
            engagement += (p.likesCount || 0) + (p.commentsCount || 0) * 2 + (p.repostsCount || 0) * 2 + (p.savesCount || 0);
          }
        }
        buckets.push({
          label: `${labelDate.getMonth() + 1}/${labelDate.getDate()}`,
          posts: postsCount,
          engagement,
        });
      }
    }
    const maxVal = Math.max(1, ...buckets.map((x) => Math.max(x.engagement, x.posts * 2)));
    return { buckets, maxVal };
  }, [published, rangeDays]);

  const topPosts = useMemo(() => {
    const scoreOf = (p: PostDoc) => {
      if (sortMetric === 'likes') return p.likesCount || 0;
      if (sortMetric === 'comments') return p.commentsCount || 0;
      if (sortMetric === 'saves') return p.savesCount || 0;
      return (p.likesCount || 0) + (p.commentsCount || 0) * 2 + (p.repostsCount || 0) * 2 + (p.savesCount || 0);
    };
    return [...published].sort((a, b) => scoreOf(b) - scoreOf(a)).slice(0, 8);
  }, [published, sortMetric]);

  const hashtagStats = useMemo(() => {
    const map = new Map<string, { tag: string; posts: number; interactions: number }>();
    for (const p of published) {
      const score = (p.likesCount || 0) + (p.commentsCount || 0) + (p.repostsCount || 0) + (p.savesCount || 0);
      for (const raw of p.hashtags || []) {
        const clean = (raw.startsWith('#') ? raw : `#${raw}`).toLowerCase();
        const prev = map.get(clean) || { tag: clean, posts: 0, interactions: 0 };
        prev.posts += 1;
        prev.interactions += score;
        map.set(clean, prev);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.interactions - a.interactions || b.posts - a.posts)
      .slice(0, 10);
  }, [published]);

  const myNotesCount = useMemo(() => notes.filter((n) => n.authorUid === myUid).length, [myUid, notes]);
  const accountDays = useMemo(() => {
    const createdMs = toMs(myProfile?.createdAt);
    if (!createdMs) return 1;
    return Math.max(1, Math.floor((Date.now() - createdMs) / 86_400_000));
  }, [myProfile?.createdAt]);

  const achievements = useMemo(
    () =>
      computeUserAchievements({
        postsCount: published.length,
        reelsCount: totals.reels,
        storiesCount,
        notesCount: myNotesCount,
        friendsCount,
        totalLikes: totals.likes,
        totalComments: totals.comments,
        totalSaves: totals.saves,
        communitiesCount,
        accountDays,
        milestonesCount,
        twoFactorEnabled: Boolean(myPrivate?.twoFactorEnabled),
      }),
    [
      accountDays,
      communitiesCount,
      friendsCount,
      milestonesCount,
      myNotesCount,
      myPrivate?.twoFactorEnabled,
      published.length,
      storiesCount,
      totals.comments,
      totals.likes,
      totals.reels,
      totals.saves,
    ]
  );

  const handleExportCsv = () => {
    const headers = ['Post ID', 'Kind', 'Privacy', 'Caption', 'Hashtags', 'Likes', 'Comments', 'Reposts', 'Saves', 'Created At'];
    const rows = published.map((p) => [
      escapeCsv(p.id),
      escapeCsv(p.kind),
      escapeCsv(p.privacy),
      escapeCsv((p.caption || '').replace(/\r?\n/g, ' ').slice(0, 200)),
      escapeCsv((p.hashtags || []).join(' ')),
      escapeCsv(p.likesCount || 0),
      escapeCsv(p.commentsCount || 0),
      escapeCsv(p.repostsCount || 0),
      escapeCsv(p.savesCount || 0),
      escapeCsv(toMs(p.createdAt) ? new Date(toMs(p.createdAt)).toISOString() : ''),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexora-creator-analytics-${myProfile?.username || 'creator'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Creator analytics CSV downloaded.', 'success');
  };

  const formatBreakdown = [
    { label: 'Photos', count: totals.photos, Icon: ImageIcon, color: 'bg-purple-600' },
    { label: 'Reels', count: totals.reels, Icon: Flame, color: 'bg-pink-500' },
    { label: 'Videos', count: totals.videos, Icon: Film, color: 'bg-orange-500' },
    { label: 'Text', count: totals.texts, Icon: Sparkles, color: 'bg-indigo-500' },
  ];

  return (
    <div className="space-y-5">
      {/* Top Action & KPI Header */}
      <div className="rounded-3xl bg-gradient-to-r from-purple-700 via-pink-600 to-orange-500 p-5 text-white shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-white/85 inline-flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5" /> Professional Creator Analytics
          </p>
          <h2 className="font-display font-bold text-lg sm:text-xl mt-0.5">
            {myProfile?.displayName || 'Creator'} · Level {achievements.level} ({achievements.levelTitle})
          </h2>
          <p className="text-xs text-white/85 mt-0.5">
            {published.length} published · {drafts.length} drafts · {totals.interactions} total interactions ·{' '}
            {totals.avgPerPost.toFixed(1)} avg/post
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-white/90 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Friends Network', value: friendsCount, Icon: Users, accent: 'text-purple-600' },
          { label: 'Published Content', value: published.length, Icon: BarChart3, accent: 'text-pink-500' },
          { label: 'Reels Shared', value: totals.reels, Icon: Film, accent: 'text-orange-500' },
          { label: 'Engagement Index', value: `${totals.engagementRatePct}%`, Icon: TrendingUp, accent: 'text-emerald-600' },
          { label: 'Total Likes', value: totals.likes, Icon: Heart, accent: 'text-pink-500' },
          { label: 'Total Comments', value: totals.comments, Icon: MessageCircle, accent: 'text-purple-600' },
          { label: 'Total Reposts', value: totals.reposts, Icon: Repeat2, accent: 'text-orange-500' },
          { label: 'Total Saves', value: totals.saves, Icon: Bookmark, accent: 'text-indigo-500' },
        ].map((kpi) => {
          const Icon = kpi.Icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4"
            >
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.accent}`} />
              </div>
              <p className="font-display font-extrabold text-2xl mt-1 font-mono tabular-nums text-zinc-950 dark:text-white">
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Activity Chart & Content Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-purple-600" />
                Engagement &amp; Publishing Trend
              </h3>
              <p className="text-[11px] text-zinc-500">Weighted interactions &amp; publishing cadence</p>
            </div>
            <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-900 p-1 rounded-xl">
              {([7, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setRangeDays(d)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    rangeDays === d ? 'bg-white dark:bg-zinc-800 text-purple-600 shadow-xs' : 'text-zinc-500'
                  }`}
                >
                  {d}D
                </button>
              ))}
            </div>
          </div>

          <div className="h-44 flex items-end justify-between gap-2 pt-4">
            {activitySeries.buckets.map((b) => {
              const barPct = Math.max(8, Math.round((Math.max(b.engagement, b.posts * 2) / activitySeries.maxVal) * 100));
              return (
                <div key={b.label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end min-w-0">
                  <span className="text-[10px] font-mono tabular-nums text-zinc-500">
                    {b.engagement > 0 ? b.engagement : b.posts > 0 ? `${b.posts}p` : '0'}
                  </span>
                  <div className="w-full max-w-[38px] flex-1 flex items-end bg-zinc-100 dark:bg-zinc-900/70 rounded-xl overflow-hidden">
                    <div
                      className="w-full rounded-xl bg-gradient-to-t from-purple-600 via-pink-500 to-orange-400 transition-all duration-300"
                      style={{ height: `${barPct}%` }}
                      title={`${b.label}: ${b.posts} posts, ${b.engagement} engagement`}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-zinc-500 truncate max-w-full">{b.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-zinc-950 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-orange-500" /> Format Breakdown
          </h3>
          <div className="space-y-3">
            {formatBreakdown.map((item) => {
              const pct = published.length > 0 ? Math.round((item.count / published.length) * 100) : 0;
              const Icon = item.Icon;
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-200">
                      <Icon className="w-3.5 h-3.5 text-zinc-500" /> {item.label}
                    </span>
                    <span className="font-mono tabular-nums text-zinc-500">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
                    <div className={`h-full rounded-full ${item.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-500 flex items-center justify-between">
            <span>Saved Drafts Ready</span>
            <span className="font-mono font-bold text-zinc-900 dark:text-white">{drafts.length}</span>
          </div>
        </div>
      </div>

      {/* Achievements & XP Level Showcase */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-zinc-950 dark:text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              Creator Achievements &amp; XP Progression
            </h3>
            <p className="text-[11px] text-zinc-500">
              {achievements.unlockedCount} / {achievements.items.length} badges unlocked · {achievements.platinumCount} Platinum
            </p>
          </div>
          <span className="px-3 py-1 rounded-xl bg-purple-600/10 text-purple-700 dark:text-purple-300 text-xs font-mono font-bold">
            {achievements.totalXp} XP · Next Lv {achievements.nextLevelXp}
          </span>
        </div>

        <div className="h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500"
            style={{ width: `${achievements.levelProgressPct}%` }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {achievements.items.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800 p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold truncate">{item.title}</span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                    item.tier === 'Platinum'
                      ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                      : item.tier === 'Gold'
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      : item.tier === 'Silver'
                      ? 'bg-zinc-300/40 text-zinc-700 dark:text-zinc-200'
                      : item.tier === 'Bronze'
                      ? 'bg-orange-500/15 text-orange-600 dark:text-orange-300'
                      : 'bg-zinc-200/60 dark:bg-zinc-800 text-zinc-500'
                  }`}
                >
                  {item.tier}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 line-clamp-1">{item.description}</p>
              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                <span>
                  {item.currentValue} {item.metricLabel}
                </span>
                <span>{item.nextTarget ? `Target: ${item.nextTarget}` : 'Maxed'}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Top Performing Posts & Hashtags */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Flame className="w-4 h-4 text-pink-500" /> Top Performing Content
            </h3>
            <select
              value={sortMetric}
              onChange={(e) => setSortMetric(e.target.value as typeof sortMetric)}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
              aria-label="Sort top posts"
            >
              <option value="engagement">Top Engagement</option>
              <option value="likes">Most Likes</option>
              <option value="comments">Most Comments</option>
              <option value="saves">Most Saved</option>
            </select>
          </div>

          {topPosts.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">
              Publish your first post or reel to track real performance metrics here.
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
                  {topPosts.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 capitalize text-zinc-500">{p.kind}</td>
                      <td className="py-2.5 pr-3 max-w-[210px] truncate font-medium">{p.caption || '(Media only)'}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.likesCount || 0}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.commentsCount || 0}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.savesCount || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Hash className="w-4 h-4 text-purple-600" /> Hashtag Performance
          </h3>
          {hashtagStats.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">
              Include #hashtags in your posts to compare tag reach and interactions.
            </p>
          ) : (
            <div className="space-y-2">
              {hashtagStats.map((h) => (
                <div
                  key={h.tag}
                  className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-purple-600 dark:text-pink-400 truncate">{h.tag}</span>
                  <span className="font-mono tabular-nums text-zinc-500 shrink-0">
                    {h.posts}p · {h.interactions} int
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
