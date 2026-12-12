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
  ArrowLeft,
  Camera,
  UserPlus,
  UserMinus,
  UserCheck,
  Trash2,
  Settings as SettingsIcon,
  Link2,
  Globe,
} from 'lucide-react';
import {
  collection,
  addDoc,
  doc,
  getDoc,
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
  writeBatch,
} from 'firebase/firestore';
import { db, formatAuthError, formatFirestoreError, formatRelativeTime, handleFirestoreError, isSafeUrl, OperationType } from '../lib/firebase';
import { callNexoraChatGpt, fetchServerHealth, uploadMediaFiles } from '../lib/api';
import {
  MESSAGE_TONE_OPTIONS,
  OUTGOING_TONE_OPTIONS,
  previewCallSound,
  stopCallAudio,
  VIDEO_RINGTONE_OPTIONS,
  VOICE_RINGTONE_OPTIONS,
  type NexoraSoundTone,
} from '../lib/soundEffects';
import { ACCENT_COLOR_LIST, CHAT_THEME_LIST } from '../lib/chatThemes';
import { getCategoryMeta, mapKindToCategory } from '../lib/notifications';
import { useNexora } from '../context/NexoraContext';
import { Avatar, VerifiedBadge } from './Avatar';
import { PostCard } from './PostCard';
import { CreatorAnalyticsPanel } from './CreatorAnalyticsPanel';
import { SecurityPrivacyCenter } from './SecurityPrivacyCenter';
import { CreatorStudio40Suite } from './universe/CreatorStudio40';
import {
  AiAccessibilityHelperCard,
  DigitalTalentShowPanel,
  MultiplayerMiniGamesPanel,
  MusicDiscoveryChallengePanel,
} from './universe/Nexora40Suites';
import {
  FOUNDER_INFO,
  type CommunityDoc,
  type CommunityJoinRequestDoc,
  type CommunityMemberDoc,
  type EventDoc,
  type NotificationDoc,
  type PostDoc,
  type ReportDoc,
} from '../types';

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
              <button
                type="button"
                key={p.uid}
                onClick={() => onOpenProfile(p.uid)}
                className="cursor-pointer touch-manipulation text-left w-full rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 flex items-center gap-3 hover:border-purple-500/40 transition-colors"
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
              </button>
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
export function NotificationsView({
  onOpenProfile,
  onOpenSettings,
  onOpenNotification,
}: {
  onOpenProfile: (uid: string) => void;
  onOpenSettings?: () => void;
  onOpenNotification?: (n: NotificationDoc) => void;
}) {
  const {
    notifications,
    profilesMap,
    acceptFriendRequest,
    rejectFriendRequest,
    friendRequests,
    markNotificationRead,
    showToast,
  } = useNexora();
  const [aiSummary, setAiSummary] = useState('');
  const [summarizing, setSummarizing] = useState(false);
  const [filterTab, setFilterTab] = useState<'all' | 'unread' | 'friends' | 'social' | 'calls'>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [busyActorUid, setBusyActorUid] = useState<string | null>(null);

  const pendingSenderSet = new Set(
    friendRequests.filter((r) => r.status === 'pending').map((r) => r.fromUid)
  );

  const markAllRead = async () => {
    const unread = notifications.filter((x) => !x.isRead);
    if (unread.length === 0) return;
    try {
      for (let i = 0; i < unread.length; i += 400) {
        const batch = writeBatch(db);
        for (const n of unread.slice(i, i + 400)) {
          batch.update(doc(db, 'notifications', n.id), { isRead: true });
        }
        await batch.commit();
      }
      showToast(`Marked ${unread.length} notifications as read.`, 'success');
    } catch {
      for (const n of unread) {
        updateDoc(doc(db, 'notifications', n.id), { isRead: true }).catch(() => {});
      }
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    if (filterTab === 'unread') return !n.isRead;
    const cat = mapKindToCategory(n.kind, n.category);
    if (filterTab === 'friends') return cat === 'friend_requests' || cat === 'friend_accepted';
    if (filterTab === 'social')
      return cat === 'comments' || cat === 'likes' || cat === 'mentions' || cat === 'story_replies';
    if (filterTab === 'calls') return cat === 'voice_calls' || cat === 'video_calls' || cat === 'messages';
    return true;
  });

  const handleSummarize = async () => {
    if (notifications.length === 0 || summarizing) return;
    setSummarizing(true);
    try {
      const list = notifications
        .slice(0, 20)
        .map((n) => `- [${n.isRead ? 'read' : 'unread'}] ${n.title}${n.body ? `: ${n.body}` : ''}`)
        .join('\n');
      const res = await callNexoraChatGpt({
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
          <p className="text-xs text-zinc-500">Friend requests, calls, messages, likes, comments &amp; replies</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <SettingsIcon className="w-3.5 h-3.5 text-purple-600" /> Notification Settings
            </button>
          )}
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
              type="button"
              onClick={markAllRead}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: `All (${notifications.length})` },
            { id: 'unread', label: `Unread (${notifications.filter((n) => !n.isRead).length})` },
            { id: 'friends', label: 'Friends' },
            { id: 'social', label: 'Social' },
            { id: 'calls', label: 'Messages & Calls' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
              filterTab === tab.id
                ? 'nexora-gradient text-white'
                : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {aiSummary && (
        <div className="rounded-2xl bg-purple-600/5 dark:bg-purple-500/10 border border-purple-500/30 p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-display font-bold text-purple-600 dark:text-purple-400 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> ChatGPT Notification Summary
            </span>
            <button type="button" onClick={() => setAiSummary('')} className="text-zinc-400 hover:text-zinc-700" aria-label="Dismiss summary">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">{aiSummary}</p>
        </div>
      )}

      {filteredNotifications.length === 0 ? (
        <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-16 text-center px-6">
          <Bell className="w-9 h-9 mx-auto text-zinc-400 mb-2" />
          <p className="font-display font-bold text-base">
            {filterTab === 'unread' ? 'No unread notifications' : "You're all caught up"}
          </p>
          <p className="text-xs text-zinc-500 mt-1">Real activity notifications will appear here automatically.</p>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
          {filteredNotifications.map((n) => {
            const actor = profilesMap[n.actorUid];
            const actorName = actor?.displayName || n.actorName || 'NEXORA Member';
            const actorPhoto = actor?.photoURL || n.actorPhoto;
            const cat = mapKindToCategory(n.kind, n.category);
            const meta = getCategoryMeta(cat);
            const isExpanded = Boolean(expandedIds[n.id]);
            const canRespondFriend = cat === 'friend_requests' && pendingSenderSet.has(n.actorUid);

            return (
              <div
                key={n.id}
                onClick={() => {
                  if (!n.isRead) void markNotificationRead(n.id);
                  if (onOpenNotification) onOpenNotification(n);
                  else if (n.actorUid) onOpenProfile(n.actorUid);
                }}
                className={`p-4 flex items-start gap-3.5 cursor-pointer transition-colors ${
                  n.isRead ? 'hover:bg-zinc-50 dark:hover:bg-zinc-900/50' : 'bg-purple-600/5 dark:bg-purple-500/10'
                }`}
              >
                <Avatar src={actorPhoto} name={actorName} size="md" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                      {meta.label}
                    </span>
                    <span className="text-[11px] text-zinc-400 shrink-0">{formatRelativeTime(n.createdAt)}</span>
                  </div>
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white mt-0.5 leading-snug">{n.title}</p>
                  {n.body && (
                    <p className={`text-xs text-zinc-600 dark:text-zinc-300 mt-1 leading-relaxed break-words ${isExpanded ? '' : 'line-clamp-2'}`}>
                      {n.body}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    {canRespondFriend && (
                      <>
                        <button
                          type="button"
                          disabled={busyActorUid === n.actorUid}
                          onClick={async (e) => {
                            e.stopPropagation();
                            setBusyActorUid(n.actorUid);
                            try {
                              await acceptFriendRequest(n.actorUid);
                              await markNotificationRead(n.id);
                            } finally {
                              setBusyActorUid(null);
                            }
                          }}
                          className="px-3 py-1 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-60"
                        >
                          <Check className="w-3 h-3" /> Accept
                        </button>
                        <button
                          type="button"
                          disabled={busyActorUid === n.actorUid}
                          onClick={async (e) => {
                            e.stopPropagation();
                            setBusyActorUid(n.actorUid);
                            try {
                              await rejectFriendRequest(n.actorUid);
                              await markNotificationRead(n.id);
                            } finally {
                              setBusyActorUid(null);
                            }
                          }}
                          className="px-3 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold"
                        >
                          Decline
                        </button>
                      </>
                    )}
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void markNotificationRead(n.id);
                        }}
                        className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                      >
                        Mark read
                      </button>
                    )}
                    {n.body && n.body.length > 90 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedIds((prev) => ({ ...prev, [n.id]: !prev[n.id] }));
                        }}
                        className="text-[11px] font-semibold text-zinc-500 hover:underline"
                      >
                        {isExpanded ? 'Show less' : 'Show full message'}
                      </button>
                    )}
                  </div>
                </div>
                {!n.isRead && <span className="w-2.5 h-2.5 rounded-full bg-purple-600 shrink-0 mt-1.5" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ===================== GROUPS & COMMUNITIES ===================== */
export function CommunitiesView({
  initialGroupId,
  onOpenProfile,
  onClearInitialGroup,
}: {
  initialGroupId?: string | null;
  onOpenProfile?: (uid: string) => void;
  onClearInitialGroup?: () => void;
}) {
  const { user, myProfile, profilesList, profilesMap, onlineUids, getFriendUids, createNotification, showToast } = useNexora();
  const myUid = user?.uid || '';

  const [communities, setCommunities] = useState<CommunityDoc[]>([]);
  const [myJoinedMap, setMyJoinedMap] = useState<Record<string, 'owner' | 'admin' | 'member'>>({});
  const [groupSearch, setGroupSearch] = useState('');
  const [filterKind, setFilterKind] = useState<'all' | 'mine' | 'clubs' | 'fans' | 'tech'>('all');

  // Create group modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Social Club');
  const [privacy, setPrivacy] = useState<'public' | 'private'>('public');
  const [rules, setRules] = useState('');
  const [createPhotoUrl, setCreatePhotoUrl] = useState('');
  const [uploadingCreatePhoto, setUploadingCreatePhoto] = useState(false);

  // Selected group detail & management
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(initialGroupId || null);
  const [groupTab, setGroupTab] = useState<'members' | 'requests' | 'settings'>('members');
  const [members, setMembers] = useState<CommunityMemberDoc[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState<'all' | 'admins'>('all');
  const [joinRequests, setJoinRequests] = useState<CommunityJoinRequestDoc[]>([]);
  const [myJoinRequest, setMyJoinRequest] = useState<CommunityJoinRequestDoc | null>(null);

  // Add / Invite member modal
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [inviteSearch, setInviteSearch] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  // Settings form state
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPrivacy, setEditPrivacy] = useState<'public' | 'private'>('public');
  const [editRules, setEditRules] = useState('');
  const [editPhoto, setEditPhoto] = useState('');
  const [uploadingGroupPhoto, setUploadingGroupPhoto] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (initialGroupId) {
      setSelectedGroupId(initialGroupId);
      onClearInitialGroup?.();
    }
  }, [initialGroupId, onClearInitialGroup]);

  // Subscribe to communities
  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'communities'), where('privacy', 'in', ['public', 'private']), limit(80)),
      (snap) => {
        setCommunities(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityDoc, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'communities')
    );
    return unsub;
  }, [myUid]);

  const communityIdsKey = communities.map((c) => `${c.id}:${c.creatorUid}`).join(',');

  // Resolve current user's membership across listed groups
  useEffect(() => {
    if (!myUid || communities.length === 0) return;
    let cancelled = false;
    Promise.all(
      communities.map(async (c) => {
        try {
          const snap = await getDoc(doc(db, 'communities', c.id, 'members', myUid));
          if (snap.exists()) {
            const role = (snap.data()?.role || 'member') as 'owner' | 'admin' | 'member';
            return [c.id, role] as const;
          }
          if (c.creatorUid === myUid) return [c.id, 'owner'] as const;
        } catch {
          // ignore
        }
        return null;
      })
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<string, 'owner' | 'admin' | 'member'> = {};
      for (const e of entries) {
        if (e) next[e[0]] = e[1];
      }
      setMyJoinedMap(next);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityIdsKey, myUid]);

  const selectedGroup = communities.find((c) => c.id === selectedGroupId) || null;
  const myMemberDoc = members.find((m) => m.uid === myUid) || null;
  const myRole: 'owner' | 'admin' | 'member' | null = selectedGroup
    ? selectedGroup.creatorUid === myUid
      ? 'owner'
      : myMemberDoc?.role || myJoinedMap[selectedGroup.id] || null
    : null;
  const isGroupManager = myRole === 'owner' || myRole === 'admin';
  const isMember = Boolean(myRole);

  // Sync settings form when selecting group
  useEffect(() => {
    if (!selectedGroup) return;
    setEditName(selectedGroup.name || '');
    setEditDesc(selectedGroup.description || '');
    setEditCategory(selectedGroup.category || 'Social Club');
    setEditPrivacy(selectedGroup.privacy || 'public');
    setEditRules(selectedGroup.rules || '');
    setEditPhoto(selectedGroup.photoURL || '');
    setConfirmDelete(false);
    setMemberSearch('');
    setMemberRoleFilter('all');
  }, [selectedGroup?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Subscribe to members of selected group
  useEffect(() => {
    if (!myUid || !selectedGroupId) {
      setMembers([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'communities', selectedGroupId, 'members'), limit(200)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityMemberDoc, 'id'>) }));
        const rank = { owner: 0, admin: 1, member: 2 };
        list.sort((a, b) => (rank[a.role] ?? 2) - (rank[b.role] ?? 2));
        setMembers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `communities/${selectedGroupId}/members`)
    );
    return unsub;
  }, [myUid, selectedGroupId]);

  // Subscribe to join requests (admins get full list; non-members check their own single doc)
  useEffect(() => {
    if (!myUid || !selectedGroupId) {
      setJoinRequests([]);
      setMyJoinRequest(null);
      return;
    }
    if (isGroupManager) {
      const unsub = onSnapshot(
        query(collection(db, 'communities', selectedGroupId, 'joinRequests'), limit(100)),
        (snap) => {
          setJoinRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityJoinRequestDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `communities/${selectedGroupId}/joinRequests`)
      );
      return unsub;
    } else {
      const unsub = onSnapshot(
        doc(db, 'communities', selectedGroupId, 'joinRequests', myUid),
        (snap) => {
          setMyJoinRequest(snap.exists() ? { id: snap.id, ...(snap.data() as Omit<CommunityJoinRequestDoc, 'id'>) } : null);
        },
        () => setMyJoinRequest(null)
      );
      return unsub;
    }
  }, [isGroupManager, myUid, selectedGroupId]);

  const handleUploadGroupPhoto = async (files: FileList | null, target: 'create' | 'edit') => {
    if (!files || files.length === 0) return;
    const setterBusy = target === 'create' ? setUploadingCreatePhoto : setUploadingGroupPhoto;
    setterBusy(true);
    try {
      const uploaded = await uploadMediaFiles(Array.from(files));
      const url = uploaded[0]?.url;
      if (url) {
        if (target === 'create') {
          setCreatePhotoUrl(url);
        } else {
          setEditPhoto(url);
          if (selectedGroup && isGroupManager) {
            await updateDoc(doc(db, 'communities', selectedGroup.id), { photoURL: url });
            showToast('Group photo updated!', 'success');
          }
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload group photo.', 'error');
    } finally {
      setterBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!myUid || name.trim().length < 2) {
      showToast('Enter a group name (at least 2 characters).', 'info');
      return;
    }
    try {
      const ref = await addDoc(collection(db, 'communities'), {
        name: name.trim().slice(0, 80),
        description: description.trim().slice(0, 500),
        category: category.trim().slice(0, 40) || 'Social Club',
        privacy,
        ...(createPhotoUrl ? { photoURL: createPhotoUrl } : {}),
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
      setMyJoinedMap((prev) => ({ ...prev, [ref.id]: 'owner' }));
      setName('');
      setDescription('');
      setRules('');
      setCreatePhotoUrl('');
      setCreateOpen(false);
      setSelectedGroupId(ref.id);
      setGroupTab('members');
      showToast('Group created!', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.CREATE, 'communities');
    }
  };

  const handleJoinPublic = async (c: CommunityDoc) => {
    if (!myUid || c.privacy !== 'public') return;
    const memberRef = doc(db, 'communities', c.id, 'members', myUid);
    try {
      const existingSnap = await getDoc(memberRef);
      if (existingSnap.exists()) {
        const existingRole = (existingSnap.data()?.role || 'member') as 'owner' | 'admin' | 'member';
        setMyJoinedMap((prev) => ({ ...prev, [c.id]: existingRole }));
        showToast(`You are already a member of ${c.name}.`, 'info');
        return;
      }
      await setDoc(memberRef, {
        uid: myUid,
        role: 'member',
        joinedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'communities', c.id), { membersCount: increment(1) });
      setMyJoinedMap((prev) => ({ ...prev, [c.id]: 'member' }));
      showToast(`Joined ${c.name}!`, 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.WRITE, `communities/${c.id}/members/${myUid}`);
    }
  };

  const handleRequestJoin = async (c: CommunityDoc) => {
    if (!myUid) return;
    const reqRef = doc(db, 'communities', c.id, 'joinRequests', myUid);
    try {
      const snap = await getDoc(reqRef);
      if (snap.exists() && snap.data()?.status === 'pending') {
        await updateDoc(reqRef, { status: 'cancelled', updatedAt: serverTimestamp() });
        showToast('Join request cancelled.', 'info');
        return;
      }
      if (snap.exists()) {
        await updateDoc(reqRef, { status: 'pending', updatedAt: serverTimestamp() });
      } else {
        await setDoc(reqRef, {
          uid: myUid,
          displayName: myProfile?.displayName || 'NEXORA Member',
          message: '',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await createNotification(
        c.creatorUid,
        'group_request',
        `${myProfile?.displayName || 'Someone'} requested to join ${c.name}`,
        'Open Group Join Requests to approve or reject.',
        c.id
      );
      showToast('Join request sent to group admins.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.WRITE, `communities/${c.id}/joinRequests/${myUid}`);
    }
  };

  const handleLeaveGroup = async (c: CommunityDoc) => {
    if (!myUid) return;
    if (c.creatorUid === myUid || myRole === 'owner') {
      showToast('Group owners cannot leave directly. Delete the group in Settings if you wish to close it.', 'info');
      return;
    }
    try {
      await deleteDoc(doc(db, 'communities', c.id, 'members', myUid));
      if (c.membersCount > 1) {
        await updateDoc(doc(db, 'communities', c.id), { membersCount: increment(-1) });
      }
      setMyJoinedMap((prev) => {
        const next = { ...prev };
        delete next[c.id];
        return next;
      });
      showToast(`Left ${c.name}.`, 'info');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.DELETE, `communities/${c.id}/members/${myUid}`);
    }
  };

  const handleAddMemberDirect = async (targetUid: string) => {
    if (!selectedGroup || !isGroupManager || busyUid) return;
    if (members.some((m) => m.uid === targetUid)) {
      showToast('This user is already a member.', 'info');
      return;
    }
    setBusyUid(targetUid);
    try {
      await setDoc(doc(db, 'communities', selectedGroup.id, 'members', targetUid), {
        uid: targetUid,
        role: 'member',
        joinedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'communities', selectedGroup.id), { membersCount: increment(1) });
      await createNotification(
        targetUid,
        'group_added',
        `You were added to ${selectedGroup.name}`,
        `${myProfile?.displayName || 'A group admin'} added you to the group.`,
        selectedGroup.id
      );
      showToast(`${profilesMap[targetUid]?.displayName || 'Member'} added to group!`, 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.WRITE, `communities/${selectedGroup.id}/members/${targetUid}`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleInviteMember = async (targetUid: string) => {
    if (!selectedGroup) return;
    const inviteUrl = `${window.location.origin}/?group=${selectedGroup.id}`;
    await createNotification(
      targetUid,
      'group_invite',
      `${myProfile?.displayName || 'Someone'} invited you to join ${selectedGroup.name}`,
      inviteUrl,
      selectedGroup.id
    );
    showToast(`Invite sent to ${profilesMap[targetUid]?.displayName || 'member'}!`, 'success');
  };

  const handleRemoveMember = async (targetUid: string) => {
    if (!selectedGroup || !isGroupManager) return;
    const targetMember = members.find((m) => m.uid === targetUid);
    if (!targetMember || targetMember.role === 'owner') {
      showToast('The group owner cannot be removed.', 'info');
      return;
    }
    setBusyUid(targetUid);
    try {
      await deleteDoc(doc(db, 'communities', selectedGroup.id, 'members', targetUid));
      if (selectedGroup.membersCount > 1) {
        await updateDoc(doc(db, 'communities', selectedGroup.id), { membersCount: increment(-1) });
      }
      showToast('Member removed from group.', 'info');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.DELETE, `communities/${selectedGroup.id}/members/${targetUid}`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleAdminRole = async (m: CommunityMemberDoc) => {
    if (!selectedGroup || !isGroupManager || m.role === 'owner') return;
    const nextRole = m.role === 'admin' ? 'member' : 'admin';
    setBusyUid(m.uid);
    try {
      await updateDoc(doc(db, 'communities', selectedGroup.id, 'members', m.uid), { role: nextRole });
      if (nextRole === 'admin') {
        await createNotification(
          m.uid,
          'group_admin',
          `You are now a Group Admin in ${selectedGroup.name}`,
          'You can manage members, settings, and join requests.',
          selectedGroup.id
        );
      }
      showToast(nextRole === 'admin' ? 'Promoted to Group Admin.' : 'Admin role removed.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.UPDATE, `communities/${selectedGroup.id}/members/${m.uid}`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleReviewJoinRequest = async (req: CommunityJoinRequestDoc, approve: boolean) => {
    if (!selectedGroup || !isGroupManager) return;
    setBusyUid(req.uid);
    try {
      if (approve) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'communities', selectedGroup.id, 'joinRequests', req.uid), {
          status: 'approved',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'communities', selectedGroup.id, 'members', req.uid), {
          uid: req.uid,
          role: 'member',
          joinedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'communities', selectedGroup.id), {
          membersCount: increment(1),
        });
        await batch.commit();
        await createNotification(
          req.uid,
          'group_approved',
          `Your request to join ${selectedGroup.name} was approved`,
          'Welcome to the group!',
          selectedGroup.id
        );
        showToast('Join request approved.', 'success');
      } else {
        await updateDoc(doc(db, 'communities', selectedGroup.id, 'joinRequests', req.uid), {
          status: 'rejected',
          updatedAt: serverTimestamp(),
        });
        showToast('Join request rejected.', 'info');
      }
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.UPDATE, `communities/${selectedGroup.id}/joinRequests/${req.uid}`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveSettings = async () => {
    if (!selectedGroup || !isGroupManager || editName.trim().length < 2) {
      showToast('Group name must be at least 2 characters.', 'info');
      return;
    }
    setSavingSettings(true);
    try {
      await updateDoc(doc(db, 'communities', selectedGroup.id), {
        name: editName.trim().slice(0, 80),
        description: editDesc.trim().slice(0, 500),
        category: editCategory.trim().slice(0, 40) || 'Social Club',
        privacy: editPrivacy,
        rules: editRules.trim().slice(0, 1000),
        photoURL: editPhoto.trim().slice(0, 500),
      });
      showToast('Group settings saved.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.UPDATE, `communities/${selectedGroup.id}`);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!selectedGroup || !isGroupManager) return;
    try {
      const memSnaps = await getDocs(collection(db, 'communities', selectedGroup.id, 'members'));
      const reqSnaps = await getDocs(collection(db, 'communities', selectedGroup.id, 'joinRequests'));
      for (const mDoc of memSnaps.docs) {
        await deleteDoc(mDoc.ref).catch(() => {});
      }
      for (const rDoc of reqSnaps.docs) {
        await deleteDoc(rDoc.ref).catch(() => {});
      }
      await deleteDoc(doc(db, 'communities', selectedGroup.id));
      setSelectedGroupId(null);
      setConfirmDelete(false);
      showToast('Group deleted.', 'info');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.DELETE, `communities/${selectedGroup.id}`);
    }
  };

  const copyInviteLink = (groupId: string) => {
    const link = `${window.location.origin}/?group=${groupId}`;
    navigator.clipboard?.writeText(link).catch(() => {});
    showToast('Group invite link copied!', 'success');
  };

  const visibleCommunities = communities.filter((c) => {
    const q = groupSearch.trim().toLowerCase();
    if (
      q &&
      !c.name.toLowerCase().includes(q) &&
      !c.description.toLowerCase().includes(q) &&
      !c.category.toLowerCase().includes(q)
    ) {
      return false;
    }
    const cat = (c.category || '').toLowerCase();
    const n = (c.name || '').toLowerCase();
    if (filterKind === 'mine') return Boolean(myJoinedMap[c.id] || c.creatorUid === myUid);
    if (filterKind === 'clubs') return cat.includes('club') || n.includes('club');
    if (filterKind === 'fans') return cat.includes('fan') || n.includes('fan');
    if (filterKind === 'tech') return cat.includes('tech') || cat.includes('study') || cat.includes('learn');
    return true;
  });

  // Render Group Management Detail Workspace when a group is open
  if (selectedGroup) {
    const adminsCount = members.filter((m) => m.role === 'owner' || m.role === 'admin').length;
    const pendingJoinRequests = joinRequests.filter((r) => r.status === 'pending');
    const filteredMembers = members.filter((m) => {
      if (memberRoleFilter === 'admins' && m.role === 'member') return false;
      const q = memberSearch.trim().toLowerCase();
      if (!q) return true;
      const p = profilesMap[m.uid];
      return (
        (p?.displayName || '').toLowerCase().includes(q) ||
        (p?.username || '').toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
      );
    });

    const myFriendUids = new Set(getFriendUids(myUid));
    const candidateUsers = profilesList
      .filter((p) => p.uid !== myUid && !members.some((m) => m.uid === p.uid))
      .filter((p) => {
        const q = inviteSearch.trim().toLowerCase();
        if (!q) return true;
        return p.displayName.toLowerCase().includes(q) || p.username.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(myFriendUids.has(b.uid)) - Number(myFriendUids.has(a.uid)));

    return (
      <div className="max-w-4xl mx-auto w-full space-y-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedGroupId(null)}
            className="min-h-[40px] px-3.5 rounded-xl bg-zinc-100 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="w-4 h-4" /> All Groups
          </button>
          <button
            type="button"
            onClick={() => copyInviteLink(selectedGroup.id)}
            className="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131622] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-purple-500/40"
          >
            <Link2 className="w-3.5 h-3.5 text-purple-600" /> Copy Invite Link
          </button>
        </div>

        {/* Group Header Card */}
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          <div className="h-28 sm:h-36 nexora-gradient relative">
            {selectedGroup.photoURL && isSafeUrl(selectedGroup.photoURL) && (
              <img
                src={selectedGroup.photoURL}
                alt={selectedGroup.name}
                className="w-full h-full object-cover opacity-80"
              />
            )}
          </div>
          <div className="px-5 pb-5 sm:px-6">
            <div className="-mt-10 mb-3 flex flex-wrap items-end justify-between gap-3 relative z-10">
              <div className="w-20 h-20 rounded-2xl border-4 border-white dark:border-[#131622] bg-gradient-to-br from-purple-600 via-pink-500 to-orange-500 overflow-hidden flex items-center justify-center text-white font-display font-bold text-2xl shadow-md">
                {selectedGroup.photoURL && isSafeUrl(selectedGroup.photoURL) ? (
                  <img src={selectedGroup.photoURL} alt={selectedGroup.name} className="w-full h-full object-cover" />
                ) : (
                  selectedGroup.name.slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2">
                {isMember ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setAddMemberOpen(true)}
                      className="min-h-[38px] px-3.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> {isGroupManager ? 'Add / Invite' : 'Invite Friends'}
                    </button>
                    {myRole !== 'owner' && (
                      <button
                        type="button"
                        onClick={() => handleLeaveGroup(selectedGroup)}
                        className="min-h-[38px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:border-red-500/40 hover:text-red-500"
                      >
                        Leave Group
                      </button>
                    )}
                  </>
                ) : selectedGroup.privacy === 'public' ? (
                  <button
                    type="button"
                    onClick={() => handleJoinPublic(selectedGroup)}
                    className="min-h-[38px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Join Group
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRequestJoin(selectedGroup)}
                    className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                      myJoinRequest?.status === 'pending'
                        ? 'border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                        : 'nexora-gradient text-white'
                    }`}
                  >
                    {myJoinRequest?.status === 'pending' ? 'Request Sent (Cancel)' : 'Request to Join'}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display font-extrabold text-xl sm:text-2xl text-zinc-950 dark:text-white">
                  {selectedGroup.name}
                </h1>
                <span className="text-xs font-semibold text-purple-600 dark:text-purple-400">
                  {selectedGroup.category}
                </span>
              </div>
              <p className="text-xs text-zinc-500 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 capitalize">
                  {selectedGroup.privacy === 'private' ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                  {selectedGroup.privacy} Group
                </span>
                <span>·</span>
                <span className="tabular-nums font-semibold text-zinc-800 dark:text-zinc-200">
                  {Math.max(selectedGroup.membersCount, members.length)} members
                </span>
                <span>·</span>
                <span className="tabular-nums">{adminsCount} admin{adminsCount === 1 ? '' : 's'}</span>
              </p>
              {selectedGroup.description && (
                <p className="text-sm text-zinc-700 dark:text-zinc-300 pt-1">{selectedGroup.description}</p>
              )}
              {selectedGroup.rules && (
                <p className="text-xs text-zinc-500 pt-1">
                  <strong>Rules:</strong> {selectedGroup.rules}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Group Management Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setGroupTab('members')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 ${
              groupTab === 'members'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-500'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Members ({members.length})
          </button>
          {isGroupManager && (
            <button
              type="button"
              onClick={() => setGroupTab('requests')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 ${
                groupTab === 'requests'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" /> Join Requests ({pendingJoinRequests.length})
            </button>
          )}
          {isGroupManager && (
            <button
              type="button"
              onClick={() => setGroupTab('settings')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 ${
                groupTab === 'settings'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              <SettingsIcon className="w-3.5 h-3.5" /> Group Settings
            </button>
          )}
        </div>

        {/* TAB 1: MEMBERS & ADMINS */}
        {groupTab === 'members' && (
          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMemberRoleFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                    memberRoleFilter === 'all' ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  All Members ({members.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMemberRoleFilter('admins')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                    memberRoleFilter === 'admins' ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  Group Admins ({adminsCount})
                </button>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search members..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            {filteredMembers.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-8">No members match your filter.</p>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filteredMembers.map((m) => {
                  const mp = profilesMap[m.uid];
                  const isOwnerRole = m.role === 'owner' || m.uid === selectedGroup.creatorUid;
                  const isAdminRole = m.role === 'admin';
                  return (
                    <div key={m.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenProfile?.(m.uid)}
                        className="flex items-center gap-3 text-left min-w-0 hover:opacity-85"
                      >
                        <Avatar
                          src={mp?.photoURL}
                          name={mp?.displayName || 'Member'}
                          size="md"
                          showStatus
                          isOnline={onlineUids.has(m.uid)}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate flex items-center gap-1">
                            {mp?.displayName || 'NEXORA Member'}
                            {mp?.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                          </p>
                          <p className="text-xs text-zinc-500 truncate">
                            @{mp?.username || m.uid.slice(0, 8)} ·{' '}
                            <span
                              className={`font-semibold capitalize ${
                                isOwnerRole
                                  ? 'text-orange-500'
                                  : isAdminRole
                                  ? 'text-purple-600 dark:text-purple-400'
                                  : 'text-zinc-500'
                              }`}
                            >
                              {isOwnerRole ? 'Group Owner' : isAdminRole ? 'Group Admin' : 'Member'}
                            </span>
                          </p>
                        </div>
                      </button>

                      {isGroupManager && !isOwnerRole && m.uid !== myUid && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busyUid === m.uid}
                            onClick={() => handleToggleAdminRole(m)}
                            className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                          >
                            {isAdminRole ? 'Remove Admin' : 'Make Admin'}
                          </button>
                          <button
                            type="button"
                            disabled={busyUid === m.uid}
                            onClick={() => handleRemoveMember(m.uid)}
                            className="px-3 py-1.5 rounded-xl text-red-600 hover:bg-red-500/10 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <UserMinus className="w-3.5 h-3.5" /> Remove
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: JOIN REQUESTS (ADMIN/OWNER ONLY) */}
        {groupTab === 'requests' && isGroupManager && (
          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
            <h2 className="text-sm font-semibold">Pending Join Requests ({pendingJoinRequests.length})</h2>
            {pendingJoinRequests.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-8">No pending join requests right now.</p>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {pendingJoinRequests.map((req) => {
                  const rp = profilesMap[req.uid];
                  return (
                    <div key={req.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenProfile?.(req.uid)}
                        className="flex items-center gap-3 text-left min-w-0"
                      >
                        <Avatar src={rp?.photoURL} name={rp?.displayName || req.displayName} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{rp?.displayName || req.displayName || 'Member'}</p>
                          <p className="text-xs text-zinc-500 truncate">
                            @{rp?.username || req.uid.slice(0, 8)} · Requested {formatRelativeTime(req.createdAt)}
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyUid === req.uid}
                          onClick={() => handleReviewJoinRequest(req, true)}
                          className="px-3.5 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyUid === req.uid}
                          onClick={() => handleReviewJoinRequest(req, false)}
                          className="px-3.5 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: GROUP SETTINGS (ADMIN/OWNER ONLY) */}
        {groupTab === 'settings' && isGroupManager && (
          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
            <h2 className="text-sm font-semibold">Group Settings &amp; Controls</h2>

            <div className="flex flex-wrap items-center gap-4">
              <div className="w-16 h-16 rounded-2xl nexora-gradient overflow-hidden flex items-center justify-center text-white font-display font-bold text-lg shrink-0">
                {editPhoto && isSafeUrl(editPhoto) ? (
                  <img src={editPhoto} alt="Group" className="w-full h-full object-cover" />
                ) : (
                  (editName || selectedGroup.name).slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="space-y-1.5">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer">
                  {uploadingGroupPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                  {uploadingGroupPhoto ? 'Uploading...' : 'Change Group Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadGroupPhoto(e.target.files, 'edit');
                      e.target.value = '';
                    }}
                  />
                </label>
                <p className="text-[11px] text-zinc-500">Upload a custom photo for your group cover &amp; avatar.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="block">
                <span className="text-xs font-medium text-zinc-500">Group Name</span>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value.slice(0, 80))}
                  className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-500">Group Privacy</span>
                <select
                  value={editPrivacy}
                  onChange={(e) => setEditPrivacy(e.target.value as 'public' | 'private')}
                  className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 font-semibold"
                >
                  <option value="public">Public (Anyone can join)</option>
                  <option value="private">Private (Requires admin approval)</option>
                </select>
              </label>
            </div>

            <label className="block text-sm">
              <span className="text-xs font-medium text-zinc-500">Category</span>
              <input
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value.slice(0, 40))}
                className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
              />
            </label>

            <label className="block text-sm">
              <span className="text-xs font-medium text-zinc-500">Group Description</span>
              <textarea
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value.slice(0, 500))}
                rows={3}
                className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none resize-none"
              />
            </label>

            <label className="block text-sm">
              <span className="text-xs font-medium text-zinc-500">Group Rules</span>
              <textarea
                value={editRules}
                onChange={(e) => setEditRules(e.target.value.slice(0, 1000))}
                rows={2}
                className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none resize-none"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="px-3.5 py-2 rounded-xl text-red-600 hover:bg-red-500/10 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Group
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteGroup}
                    className="px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold"
                  >
                    Confirm Delete Group
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-zinc-500"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={savingSettings}
                onClick={handleSaveSettings}
                className="px-5 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingSettings ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        )}

        {/* Add / Invite Members Modal */}
        {addMemberOpen && (
          <div onClick={() => setAddMemberOpen(false)} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base">
                  {isGroupManager ? 'Add or Invite Members' : 'Invite Friends'}
                </h3>
                <button onClick={() => setAddMemberOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                value={inviteSearch}
                onChange={(e) => setInviteSearch(e.target.value)}
                placeholder="Search users by name or @username..."
                className="w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
              />
              <div className="max-h-64 overflow-y-auto space-y-2">
                {candidateUsers.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-6">No other users available to add.</p>
                ) : (
                  candidateUsers.slice(0, 30).map((p) => (
                    <div key={p.uid} className="flex items-center justify-between gap-2 p-2 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={p.photoURL} name={p.displayName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{p.displayName}</p>
                          <p className="text-[11px] text-zinc-500 truncate">
                            @{p.username} {myFriendUids.has(p.uid) ? '· Friend' : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isGroupManager && (
                          <button
                            type="button"
                            disabled={busyUid === p.uid}
                            onClick={() => handleAddMemberDirect(p.uid)}
                            className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-[11px] font-semibold disabled:opacity-50"
                          >
                            Add
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleInviteMember(p.uid)}
                          className="px-2.5 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-[11px] font-semibold"
                        >
                          Invite
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <button
                type="button"
                onClick={() => copyInviteLink(selectedGroup.id)}
                className="w-full py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5 text-purple-600" /> Copy Group Invite Link
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl">NEXORA Groups &amp; Communities</h1>
          <p className="text-xs text-zinc-500">Create groups, manage members &amp; admins, approve requests &amp; share invites</p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="px-4 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Create Group
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'All Groups'],
              ['mine', 'My Groups'],
              ['clubs', 'Social Clubs'],
              ['fans', 'Fan Clubs'],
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

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={groupSearch}
            onChange={(e) => setGroupSearch(e.target.value)}
            placeholder="Search groups..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>
      </div>

      {visibleCommunities.length === 0 ? (
        <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-16 text-center px-6">
          <Users className="w-9 h-9 mx-auto text-zinc-400 mb-2" />
          <p className="font-display font-bold text-base">No groups match this filter yet</p>
          <p className="text-xs text-zinc-500 mt-1">Create a group with custom photo, privacy, admins, and invite link.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleCommunities.map((c) => {
            const role = myJoinedMap[c.id] || (c.creatorUid === myUid ? 'owner' : null);
            return (
              <div
                key={c.id}
                onClick={() => {
                  setSelectedGroupId(c.id);
                  setGroupTab('members');
                }}
                className="cursor-pointer rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 hover:border-purple-500/40 p-5 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl nexora-gradient shrink-0 overflow-hidden flex items-center justify-center text-white font-display font-bold text-sm">
                    {c.photoURL && isSafeUrl(c.photoURL) ? (
                      <img src={c.photoURL} alt={c.name} className="w-full h-full object-cover" />
                    ) : (
                      c.name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-zinc-500 capitalize truncate">
                      {c.category} · {c.privacy} · <span className="tabular-nums">{c.membersCount} members</span>
                    </p>
                    <h3 className="font-display font-bold text-base mt-0.5 truncate">{c.name}</h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 line-clamp-2">{c.description}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  <span className="text-[11px] font-semibold text-purple-600 dark:text-purple-400">
                    {role === 'owner'
                      ? 'Owner · Manage Group'
                      : role === 'admin'
                      ? 'Admin · Manage Group'
                      : role === 'member'
                      ? 'Member · View Group'
                      : c.privacy === 'private'
                      ? 'Private · Tap to Request'
                      : 'Public · Tap to Join'}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-zinc-400" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Create New Group</h3>
              <button onClick={() => setCreateOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl nexora-gradient overflow-hidden flex items-center justify-center text-white font-bold shrink-0">
                {createPhotoUrl && isSafeUrl(createPhotoUrl) ? (
                  <img src={createPhotoUrl} alt="Group" className="w-full h-full object-cover" />
                ) : (
                  <Users className="w-5 h-5" />
                )}
              </div>
              <label className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                {uploadingCreatePhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                {uploadingCreatePhoto ? 'Uploading...' : 'Group Photo (Optional)'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadGroupPhoto(e.target.files, 'create');
                    e.target.value = '';
                  }}
                />
              </label>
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
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name" className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm" />
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Group description" className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm" />
            <div className="flex gap-2">
              <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="flex-1 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs" />
              <select value={privacy} onChange={(e) => setPrivacy(e.target.value as 'public' | 'private')} className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold">
                <option value="public">Public</option>
                <option value="private">Private</option>
              </select>
            </div>
            <textarea value={rules} onChange={(e) => setRules(e.target.value)} rows={2} placeholder="Group rules (optional)" className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs" />
            <button onClick={handleCreate} className="w-full py-2.5 rounded-xl nexora-gradient text-white text-sm font-semibold">
              Create Group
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

/* ===================== CREATOR STUDIO (Real Analytics & Creator Dashboard) ===================== */
export function CreatorStudioView() {
  const [studioTab, setStudioTab] = useState<'analytics' | 'poster_thumb' | 'fonts' | 'collabs' | 'contests'>('analytics');

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl">Professional Creator Dashboard</h1>
        <p className="text-xs text-zinc-500">Live analytics, engagement trends, AI Poster &amp; Thumbnail Studio, Custom Fonts, Collabs &amp; Contests</p>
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
        <CreatorAnalyticsPanel />
      ) : (
        <CreatorStudio40Suite key={studioTab} initialTab={studioTab} />
      )}
    </div>
  );
}

/* ===================== ENTERTAINMENT HUB ===================== */
export function EntertainmentView({
  onOpenMusic,
  onOpenChatGpt,
}: {
  onOpenMusic: () => void;
  onOpenChatGpt: () => void;
}) {
  const [tab, setTab] = useState<'hub' | 'games' | 'music_challenge' | 'talent'>('hub');
  const [quizScore, setQuizScore] = useState<number | null>(null);
  const [selected, setSelected] = useState<Record<number, number>>({});

  const questions = [
    {
      q: 'Who is the Founder of NEXORA?',
      opts: ['Santosh Timilsena', 'Alex Mercer', 'Rohan Sharma', 'Liam Chen'],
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
              onClick={onOpenChatGpt}
              className="text-left rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 hover:border-pink-500/50 transition-colors"
            >
              <Sparkles className="w-6 h-6 text-pink-500 mb-3" />
              <h3 className="font-display font-bold text-base">Ask ChatGPT</h3>
              <p className="text-xs text-zinc-500 mt-1">Chat, generate captions, study help &amp; 50+ language translations with OpenAI ChatGPT.</p>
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
export function SettingsView({ onOpenNotificationSettings }: { onOpenNotificationSettings?: () => void }) {
  const {
    user,
    myProfile,
    myPrivate,
    blocks,
    profilesMap,
    unblockUser,
    darkMode,
    toggleDarkMode,
    sessionStartMs,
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

  const [sessionSeconds, setSessionSeconds] = useState(() =>
    Math.max(0, Math.floor((Date.now() - sessionStartMs) / 1000))
  );
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSessionSeconds(Math.max(0, Math.floor((Date.now() - sessionStartMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionStartMs]);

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
        <h1 className="font-display font-bold text-2xl">Settings &amp; Security Center</h1>
        <p className="text-xs text-zinc-500">Security, 2FA, devices, backups, privacy, accessibility &amp; digital wellbeing</p>
      </div>

      {/* Advanced Security & Privacy Center (#1, #2, #3, #18 My Reports, #19 Backup & Recovery) */}
      <SecurityPrivacyCenter />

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
            value={myProfile?.messagePrivacy || myPrivate?.messagePrivacy || 'everyone'}
            onChange={(e) => {
              const val = e.target.value === 'friends' ? 'friends' : 'everyone';
              void updateSetting({ messagePrivacy: val });
              if (myUid) {
                updateDoc(doc(db, 'profiles', myUid), {
                  messagePrivacy: val,
                  updatedAt: serverTimestamp(),
                }).catch(() => {});
              }
            }}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            <option value="everyone">Everyone</option>
            <option value="friends">Friends Only</option>
          </select>
        </div>

        <label className="flex items-center justify-between cursor-pointer gap-4">
          <div>
            <p className="text-sm font-medium">Quiet / Silent Mode</p>
            <p className="text-xs text-zinc-500">Silence all incoming ringtones and notification sounds</p>
          </div>
          <input
            type="checkbox"
            checked={Boolean(myPrivate?.quietMode)}
            onChange={(e) => {
              if (e.target.checked) stopCallAudio();
              updateSetting({ quietMode: e.target.checked });
            }}
            className="w-4 h-4 accent-purple-600 shrink-0"
          />
        </label>

        {/* Master Sound & Calling Ringtones */}
        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">Calling, Ringtones &amp; Message Sounds</p>
              <p className="text-xs text-zinc-500">Customize voice/video ringtones, outgoing call tones &amp; volume</p>
            </div>
            <div className="flex items-center gap-2">
              {onOpenNotificationSettings && (
                <button
                  type="button"
                  onClick={onOpenNotificationSettings}
                  className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Bell className="w-3.5 h-3.5" /> Smart 10-Category Alerts
                </button>
              )}
              <button
                type="button"
                onClick={() => stopCallAudio()}
                className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Stop Audio
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Sound &amp; Ringtone Volume</span>
              <span className="font-mono font-semibold tabular-nums">
                {Math.round((typeof myPrivate?.soundVolume === 'number' ? myPrivate.soundVolume : 0.85) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((typeof myPrivate?.soundVolume === 'number' ? myPrivate.soundVolume : 0.85) * 100)}
              onChange={(e) => updateSetting({ soundVolume: Number(e.target.value) / 100 })}
              className="w-full accent-purple-600"
              aria-label="Sound volume"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 cursor-pointer gap-2">
              <span className="text-xs font-medium">Incoming Call Ringtone</span>
              <input
                type="checkbox"
                checked={myPrivate?.callRingtoneEnabled !== false}
                onChange={(e) => updateSetting({ callRingtoneEnabled: e.target.checked })}
                className="w-4 h-4 accent-purple-600 shrink-0"
              />
            </label>
            <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 cursor-pointer gap-2">
              <span className="text-xs font-medium">Outgoing Calling Tone</span>
              <input
                type="checkbox"
                checked={myPrivate?.outgoingToneEnabled !== false}
                onChange={(e) => updateSetting({ outgoingToneEnabled: e.target.checked })}
                className="w-4 h-4 accent-purple-600 shrink-0"
              />
            </label>
          </div>

          {/* Incoming Voice Call Ringtone */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold">Incoming Voice Ringtone</p>
              <p className="text-[11px] text-zinc-500">Plays during incoming audio calls</p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={myPrivate?.ringtoneVoice || 'aurora'}
                onChange={(e) => {
                  const v = e.target.value;
                  updateSetting({ ringtoneVoice: v });
                  previewCallSound('voice', v, myPrivate?.soundVolume ?? 0.85, myPrivate?.customRingtoneUrl);
                }}
                className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
                aria-label="Voice call ringtone"
              >
                {VOICE_RINGTONE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  previewCallSound(
                    'voice',
                    myPrivate?.ringtoneVoice || 'aurora',
                    myPrivate?.soundVolume ?? 0.85,
                    myPrivate?.customRingtoneUrl
                  )
                }
                className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Volume2 className="w-3.5 h-3.5" /> Test
              </button>
            </div>
          </div>

          {/* Incoming Video Call Ringtone */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold">Incoming Video Ringtone</p>
              <p className="text-[11px] text-zinc-500">Distinct melody for incoming video calls</p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={myPrivate?.ringtoneVideo || 'cinema'}
                onChange={(e) => {
                  const v = e.target.value;
                  updateSetting({ ringtoneVideo: v });
                  previewCallSound('video', v, myPrivate?.soundVolume ?? 0.85, myPrivate?.customRingtoneUrl);
                }}
                className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
                aria-label="Video call ringtone"
              >
                {VIDEO_RINGTONE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  previewCallSound(
                    'video',
                    myPrivate?.ringtoneVideo || 'cinema',
                    myPrivate?.soundVolume ?? 0.85,
                    myPrivate?.customRingtoneUrl
                  )
                }
                className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Volume2 className="w-3.5 h-3.5" /> Test
              </button>
            </div>
          </div>

          {/* Outgoing Ringback Tone */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold">Outgoing Calling / Ringback Tone</p>
              <p className="text-[11px] text-zinc-500">Plays while waiting for peer to pick up</p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={myPrivate?.outgoingTone || 'us_ringback'}
                onChange={(e) => {
                  const v = e.target.value;
                  updateSetting({ outgoingTone: v });
                  previewCallSound('outgoing', v, myPrivate?.soundVolume ?? 0.75);
                }}
                className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
                aria-label="Outgoing calling tone"
              >
                {OUTGOING_TONE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  previewCallSound('outgoing', myPrivate?.outgoingTone || 'us_ringback', myPrivate?.soundVolume ?? 0.75)
                }
                className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Volume2 className="w-3.5 h-3.5" /> Test
              </button>
            </div>
          </div>

          {/* Custom Audio File Ringtone Upload */}
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold">Custom Uploaded Ringtone</p>
              <p className="text-[11px] text-zinc-500 truncate">
                {myPrivate?.customRingtoneUrl ? 'Custom audio file configured' : 'Optional MP3/WAV/M4A file for custom calls'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="px-3 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-semibold cursor-pointer hover:bg-purple-700">
                Upload Audio
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    try {
                      const uploaded = await uploadMediaFiles([f]);
                      if (uploaded[0]?.url) {
                        await updateSetting({ customRingtoneUrl: uploaded[0].url, ringtoneVoice: 'custom' });
                        showToast('Custom ringtone uploaded and selected.', 'success');
                      }
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Failed to upload audio.', 'error');
                    }
                  }}
                />
              </label>
              {myPrivate?.customRingtoneUrl && (
                <button
                  type="button"
                  onClick={() => updateSetting({ customRingtoneUrl: '', ringtoneVoice: 'aurora' })}
                  className="px-2.5 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-red-600"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Message Notification Sound & Tone */}
          <label className="flex items-center justify-between cursor-pointer gap-4 pt-1">
            <div>
              <p className="text-xs font-semibold">Message &amp; Activity Notification Sound</p>
              <p className="text-[11px] text-zinc-500">Play subtle audio cues for incoming messages</p>
            </div>
            <input
              type="checkbox"
              checked={myPrivate?.notificationSound !== false}
              onChange={(e) => updateSetting({ notificationSound: e.target.checked })}
              className="w-4 h-4 accent-purple-600 shrink-0"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Message Tone</span>
            <div className="flex items-center gap-2">
              <select
                value={myPrivate?.notificationTone || 'chime'}
                onChange={(e) => {
                  const t = e.target.value as NexoraSoundTone;
                  updateSetting({ notificationTone: t });
                  previewCallSound('message', t, myPrivate?.soundVolume ?? 0.85);
                }}
                className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
                aria-label="Notification tone"
              >
                {MESSAGE_TONE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  previewCallSound('message', myPrivate?.notificationTone || 'chime', myPrivate?.soundVolume ?? 0.85)
                }
                className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Volume2 className="w-3.5 h-3.5" /> Test
              </button>
            </div>
          </div>

          {/* Saved Default Chat Theme & Accent */}
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Default Message Theme</label>
              <select
                value={myPrivate?.defaultChatTheme || 'classic_minimal'}
                onChange={(e) => updateSetting({ defaultChatTheme: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
              >
                {CHAT_THEME_LIST.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Default Chat Accent Color</label>
              <select
                value={myPrivate?.defaultAccentColor || 'purple'}
                onChange={(e) => updateSetting({ defaultAccentColor: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
              >
                {ACCENT_COLOR_LIST.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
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
  const [reportFilter, setReportFilter] = useState<'all' | 'open' | 'resolved' | 'dismissed'>('all');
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

  const visibleReports = reportFilter === 'all' ? reports : reports.filter((r) => r.status === reportFilter);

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
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Content &amp; User Reports ({visibleReports.length})</h2>
          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-900 p-1 rounded-xl">
            {(['all', 'open', 'resolved', 'dismissed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setReportFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                  reportFilter === st
                    ? 'bg-white dark:bg-zinc-800 text-purple-600 shadow-xs'
                    : 'text-zinc-500'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
        {visibleReports.length === 0 ? (
          <p className="text-xs text-zinc-500 py-6 text-center">No moderation reports match this filter.</p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {visibleReports.map((r) => (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 capitalize">
                    <span>{r.targetType}</span>
                    {r.category && (
                      <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                        {r.category.replace('_', ' ')}
                      </span>
                    )}
                    <span>
                      · Status: <span className="font-semibold text-zinc-900 dark:text-white">{r.status}</span>
                    </span>
                  </div>
                  <p className="text-sm mt-0.5">{r.reason}</p>
                  <p className="text-[10px] font-mono text-zinc-400 mt-0.5">Target ID: {r.targetId}</p>
                </div>
                {r.status === 'open' && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {(r.targetType === 'post' || r.targetType === 'reel') && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteDoc(doc(db, 'posts', r.targetId)).catch(() => {});
                            await updateDoc(doc(db, 'reports', r.id), { status: 'resolved', updatedAt: serverTimestamp() });
                            showToast('Reported content removed & report resolved.', 'success');
                          } catch (err) {
                            showToast(formatFirestoreError(err).message, 'error');
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Remove Content
                      </button>
                    )}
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
