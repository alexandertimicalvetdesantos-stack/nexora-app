import { lazy, Suspense, useEffect, useState } from 'react';
import {
  ImagePlus,
  Video,
  Music2,
  MapPin,
  Wand2,
  Plus,
  X,
  Loader2,
  FileText,
  Hash,
  Orbit,
  ArrowUpRight,
  Camera,
  Archive,
} from 'lucide-react';
import {
  collection,
  addDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, isSafeUrl, OperationType } from '../lib/firebase';
import { uploadMediaFiles, callNexoraGimini } from '../lib/api';
import { useNexora } from '../context/NexoraContext';
import { Avatar } from './Avatar';
import { ShareNoteBar } from './ShareNoteBar';
import { PostCard } from './PostCard';
import { MusicLibrary } from './MusicLibraryModal';
import { UNIVERSE_FEATURES, UNIVERSE_CATEGORIES } from '../data/universeCatalog';
import type { MusicTrack, PostDoc, StoryDoc } from '../types';
import type { StoryStudioModalProps } from './story/StoryStudioModal';

const StoryStudioModal = lazy(() =>
  import('./story/StoryStudioModal').then((m) => ({ default: m.StoryStudioModal }))
);
const StoryViewerModal = lazy(() =>
  import('./story/StoryViewerModal').then((m) => ({ default: m.StoryViewerModal }))
);

const FILTERS = [
  { id: 'none', label: 'Original' },
  { id: 'warm', label: 'Warm' },
  { id: 'cool', label: 'Cool' },
  { id: 'vivid', label: 'Vivid' },
  { id: 'fade', label: 'Fade' },
  { id: 'mono', label: 'Mono' },
];

const STORY_BACKGROUNDS = [
  'linear-gradient(135deg, #7C3AED 0%, #EC4899 55%, #F97316 100%)',
  'linear-gradient(135deg, #1E1B4B 0%, #6D28D9 100%)',
  'linear-gradient(135deg, #BE185D 0%, #FB923C 100%)',
  'linear-gradient(135deg, #0F172A 0%, #334155 100%)',
];

interface HomeFeedViewProps {
  onOpenProfile: (uid: string) => void;
  onSharePostToMessage: (post: PostDoc) => void;
  onOpenUniverse: () => void;
  onOpenReels?: () => void;
  externalOpenComposer?: boolean;
  onComposerHandled?: () => void;
}

export function HomeFeedView({
  onOpenProfile,
  onSharePostToMessage,
  onOpenUniverse,
  onOpenReels,
  externalOpenComposer,
  onComposerHandled,
}: HomeFeedViewProps) {
  const {
    user,
    myProfile,
    myPrivate,
    profilesMap,
    onlineUids,
    getFriendUids,
    blocks,
    showToast,
  } = useNexora();

  const myUid = user?.uid || '';
  const [feedMode, setFeedMode] = useState<'all' | 'friends' | 'drafts'>('all');
  const [posts, setPosts] = useState<PostDoc[]>([]);
  const [stories, setStories] = useState<StoryDoc[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);

  // Post Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'friends' | 'private'>('public');
  const [filter, setFilter] = useState('none');
  const [uploadedUrls, setUploadedUrls] = useState<string[]>([]);
  const [postKind, setPostKind] = useState<'text' | 'photo' | 'video'>('text');
  const [postMusic, setPostMusic] = useState<MusicTrack | null>(null);
  const [musicTarget, setMusicTarget] = useState<'post' | null>(null);
  const [uploading, setUploading] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Story Studio 2040 & Interactive Viewer state
  const [storyStudioOpen, setStoryStudioOpen] = useState(false);
  const [storyStudioMode, setStoryStudioMode] =
    useState<NonNullable<StoryStudioModalProps['initialMode']>>('gallery');
  const [seedAddYours, setSeedAddYours] = useState<string | undefined>(undefined);
  const [seedRemix, setSeedRemix] = useState<StoryDoc | null>(null);
  const [viewerStories, setViewerStories] = useState<StoryDoc[] | null>(null);
  const [viewerIndex, setViewerIndex] = useState(0);

  useEffect(() => {
    if (externalOpenComposer) {
      setComposerOpen(true);
      onComposerHandled?.();
    }
  }, [externalOpenComposer, onComposerHandled]);

  useEffect(() => {
    if (!myUid) return;
    let sharedPosts: PostDoc[] = [];
    let ownPosts: PostDoc[] = [];

    const mergeAndSort = () => {
      const map = new Map<string, PostDoc>();
      for (const p of sharedPosts) map.set(p.id, p);
      for (const p of ownPosts) map.set(p.id, p);
      const items = Array.from(map.values());
      items.sort((a, b) => {
        const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        return bm - am;
      });
      setPosts(items);
      setLoadingPosts(false);
    };

    const loadTimeout = window.setTimeout(() => {
      setLoadingPosts(false);
    }, 8000);

    const unsubSharedPosts = onSnapshot(
      query(
        collection(db, 'posts'),
        where('isDraft', '==', false),
        where('privacy', 'in', ['public', 'friends']),
        limit(40)
      ),
      (snap) => {
        window.clearTimeout(loadTimeout);
        sharedPosts = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) }));
        mergeAndSort();
      },
      (err) => {
        window.clearTimeout(loadTimeout);
        setLoadingPosts(false);
        handleFirestoreError(err, OperationType.LIST, 'posts');
      }
    );

    const unsubOwnPosts = onSnapshot(
      query(collection(db, 'posts'), where('authorUid', '==', myUid), limit(30)),
      (snap) => {
        window.clearTimeout(loadTimeout);
        ownPosts = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) }));
        mergeAndSort();
      },
      (err) => {
        window.clearTimeout(loadTimeout);
        setLoadingPosts(false);
        handleFirestoreError(err, OperationType.LIST, 'posts');
      }
    );

    let sharedStories: StoryDoc[] = [];
    let ownStories: StoryDoc[] = [];
    let customStories: StoryDoc[] = [];

    const mergeStories = () => {
      const now = Date.now();
      const map = new Map<string, StoryDoc>();
      for (const s of [...sharedStories, ...ownStories, ...customStories]) map.set(s.id, s);
      const items = Array.from(map.values()).filter((s) => s.expiresAtMs > now || s.isHighlight);
      items.sort((a, b) => {
        const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        return bm - am;
      });
      setStories(items);
    };

    const unsubStories = onSnapshot(
      query(
        collection(db, 'stories'),
        where('privacy', 'in', ['public', 'friends', 'close_friends']),
        limit(35)
      ),
      (snap) => {
        sharedStories = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoryDoc, 'id'>) }));
        mergeStories();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'stories')
    );

    const unsubOwnStories = onSnapshot(
      query(collection(db, 'stories'), where('authorUid', '==', myUid), limit(25)),
      (snap) => {
        ownStories = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoryDoc, 'id'>) }));
        mergeStories();
      },
      () => {}
    );

    const unsubCustomStories = onSnapshot(
      query(collection(db, 'stories'), where('allowedUids', 'array-contains', myUid), limit(40)),
      (snap) => {
        customStories = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoryDoc, 'id'>) }));
        mergeStories();
      },
      () => {}
    );

    return () => {
      unsubSharedPosts();
      unsubOwnPosts();
      unsubStories();
      unsubOwnStories();
      unsubCustomStories();
    };
  }, [myUid]);

  const friendUids = new Set(getFriendUids(myUid));
  const blockedUids = new Set(blocks.filter((b) => b.kind === 'block').map((b) => b.blockedUid));
  const hiddenPostIds = new Set(myPrivate?.hiddenPostIds || []);

  const visiblePosts = posts.filter((p) => {
    if (p.kind === 'reel') return false;
    if (blockedUids.has(p.authorUid)) return false;
    if (hiddenPostIds.has(p.id)) return false;
    if (feedMode === 'drafts') return p.authorUid === myUid && p.isDraft;
    if (p.isDraft) return false;
    if (feedMode === 'friends') {
      return p.authorUid === myUid || friendUids.has(p.authorUid);
    }
    if (p.privacy === 'private') return p.authorUid === myUid;
    if (p.privacy === 'friends') return p.authorUid === myUid || friendUids.has(p.authorUid);
    return true;
  });

  const activeStories24h = stories.filter((s) => {
    if (s.isDraft || s.isArchived) return false;
    if (s.expiresAtMs <= Date.now()) return false;
    if (blockedUids.has(s.authorUid)) return false;
    if (s.authorUid === myUid) return true;
    if (s.hiddenFromUids?.includes(myUid)) return false;
    if (s.collaboratorUids?.includes(myUid)) return true;
    if (s.privacy === 'public') return true;
    if (s.privacy === 'custom') return Boolean(s.allowedUids?.includes(myUid));
    if (s.privacy === 'close_friends') {
      if (s.allowedUids && s.allowedUids.length > 0) return s.allowedUids.includes(myUid);
      return friendUids.has(s.authorUid);
    }
    return friendUids.has(s.authorUid);
  });

  const handleUploadPostMedia = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const selected = Array.from(files).slice(0, 10 - uploadedUrls.length);
      const uploaded = await uploadMediaFiles(selected);
      const urls = uploaded.map((u) => u.url);
      setUploadedUrls((prev) => [...prev, ...urls].slice(0, 10));
      if (uploaded.some((u) => u.mimeType.startsWith('video/'))) {
        setPostKind('video');
      } else {
        setPostKind('photo');
      }
      showToast(`${uploaded.length} file${uploaded.length > 1 ? 's' : ''} uploaded.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleAiAssist = async (mode: 'caption' | 'hashtags') => {
    const seed = caption.trim() || location.trim() || 'sharing a new moment with friends on NEXORA';
    setAiBusy(true);
    try {
      const res = await callNexoraGimini({ mode, prompt: seed });
      if (mode === 'caption') {
        const firstLine = res.text.split('\n').find((l) => l.trim().length > 0) || res.text;
        setCaption(firstLine.replace(/^\d+[\).\s-]+/, '').trim());
      } else {
        setCaption((prev) => `${prev.trim()}${prev.trim() ? '\n\n' : ''}${res.text.trim()}`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI assist failed.', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const handlePublishPost = async (asDraft = false) => {
    if (!myUid) return;
    const trimmed = caption.trim().slice(0, 2200);
    if (!trimmed && uploadedUrls.length === 0) {
      showToast('Add text, photos, or a video to publish.', 'info');
      return;
    }
    const hashtags = Array.from(new Set(trimmed.match(/#[a-zA-Z0-9_]+/g) || [])).slice(0, 15);
    const mentions = Array.from(new Set(trimmed.match(/@[a-zA-Z0-9_.]+/g) || [])).slice(0, 15);
    setPublishing(true);
    try {
      await addDoc(collection(db, 'posts'), {
        authorUid: myUid,
        kind: uploadedUrls.length === 0 ? 'text' : postKind,
        caption: trimmed,
        mediaUrls: uploadedUrls,
        filter,
        location: location.trim().slice(0, 120),
        hashtags,
        mentions,
        musicTrack: postMusic
          ? {
              trackId: postMusic.trackId,
              title: postMusic.title.slice(0, 160),
              artist: postMusic.artist.slice(0, 160),
              artworkUrl: (postMusic.artworkUrl || '').slice(0, 500),
              previewUrl: (postMusic.previewUrl || '').slice(0, 500),
              region: (postMusic.region || 'global').slice(0, 40),
            }
          : null,
        privacy,
        isDraft: asDraft,
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        savesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCaption('');
      setLocation('');
      setUploadedUrls([]);
      setPostKind('text');
      setPostMusic(null);
      setFilter('none');
      setComposerOpen(false);
      showToast(asDraft ? 'Saved to Drafts.' : 'Post published!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posts');
    } finally {
      setPublishing(false);
    }
  };

  const openStoryStudio = (
    mode: NonNullable<StoryStudioModalProps['initialMode']> = 'gallery',
    opts?: { addYours?: string; remix?: StoryDoc | null }
  ) => {
    setStoryStudioMode(mode);
    setSeedAddYours(opts?.addYours);
    setSeedRemix(opts?.remix || null);
    setStoryStudioOpen(true);
  };

  const openStoryAt = (story: StoryDoc, pool = activeStories24h) => {
    const i = pool.findIndex((s) => s.id === story.id);
    setViewerStories(i >= 0 ? pool : [story]);
    setViewerIndex(Math.max(0, i));
  };

  return (
    <div className="max-w-2xl mx-auto w-full">
      {/* NEXORA UNIVERSE Centralized Feature Hub Entry Point */}
      <button
        type="button"
        onClick={onOpenUniverse}
        className="group relative w-full mb-5 rounded-3xl overflow-hidden bg-gradient-to-r from-[#3B0764] via-[#7C3AED] to-[#EC4899] p-[1px] text-left shadow-lg shadow-purple-600/15 hover:shadow-xl hover:shadow-purple-600/25 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
      >
        <div className="relative rounded-[23px] bg-gradient-to-br from-[#2E1065] via-[#6D28D9] to-[#F97316] px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-3 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full bg-white/15 blur-2xl group-hover:scale-125 transition-transform duration-500"
          />
          <div className="relative z-10 flex items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shrink-0 group-hover:rotate-12 transition-transform duration-300">
              <Orbit className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="font-display font-extrabold text-sm sm:text-base text-white tracking-tight truncate">
                NEXORA UNIVERSE · 2040
              </p>
              <p className="text-[11px] sm:text-xs text-white/85 truncate">
                {UNIVERSE_CATEGORIES.length} worlds · {UNIVERSE_FEATURES.length} features · Live Sports &amp; Gemini AI
              </p>
            </div>
          </div>
          <span className="relative z-10 shrink-0 min-h-[36px] px-3 sm:px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-display font-semibold inline-flex items-center gap-1 backdrop-blur-sm">
            <span className="hidden sm:inline">Explore</span>
            <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </span>
        </div>
      </button>

      {/* Share Notes tray (also featured at top of Profile) */}
      <ShareNoteBar variant="home" onOpenProfile={onOpenProfile} />

      {/* 24-Hour Stories Strip + Story Studio 2040 Entry */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">24-Hour Stories</h3>
            <span className="text-[11px] text-zinc-400 tabular-nums">{activeStories24h.length} active</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openStoryStudio('camera')}
              className="px-2.5 py-1 rounded-lg bg-purple-600/10 hover:bg-purple-600/20 text-purple-600 dark:text-purple-300 text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <Camera className="w-3 h-3" /> Studio
            </button>
            <button
              type="button"
              onClick={() => openStoryStudio('vault_archive')}
              className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-[11px] font-medium inline-flex items-center gap-1"
              title="Story Archive, Drafts & Highlights"
            >
              <Archive className="w-3 h-3" /> Vault
            </button>
          </div>
        </div>
        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => openStoryStudio('gallery')}
            className="shrink-0 w-[86px] flex flex-col items-center gap-1.5 group"
          >
            <div className="relative w-16 h-16 rounded-2xl border-2 border-dashed border-purple-500/50 bg-gradient-to-br from-purple-500/10 via-pink-500/10 to-orange-500/10 group-hover:from-purple-500/20 group-hover:to-orange-500/20 flex items-center justify-center text-purple-600 dark:text-purple-400 transition-colors">
              <Plus className="w-6 h-6" />
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full nexora-gradient text-white flex items-center justify-center shadow">
                <Camera className="w-2.5 h-2.5" />
              </span>
            </div>
            <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 truncate w-full text-center">
              Add Story
            </span>
          </button>

          {activeStories24h.map((s) => {
            const author = profilesMap[s.authorUid];
            const ringStyle =
              s.privacy === 'close_friends'
                ? 'p-[2px] rounded-full bg-emerald-500'
                : s.isGlobal
                  ? 'p-[2px] rounded-full bg-gradient-to-tr from-sky-400 to-purple-500'
                  : '';
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => openStoryAt(s)}
                className="shrink-0 w-[86px] flex flex-col items-center gap-1.5"
              >
                <div className={ringStyle}>
                  <Avatar
                    src={author?.photoURL}
                    name={author?.displayName}
                    size="lg"
                    ring={!ringStyle}
                    showStatus
                    isOnline={onlineUids.has(s.authorUid)}
                  />
                </div>
                <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 truncate w-full text-center">
                  {s.authorUid === myUid ? 'Your Story' : author?.displayName || 'Friend'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Create Post Box */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 mb-5">
        <div className="flex items-center gap-3">
          <Avatar src={myProfile?.photoURL} name={myProfile?.displayName} size="md" showStatus isOnline={onlineUids.has(myUid)} />
          <button
            onClick={() => setComposerOpen(true)}
            className="flex-1 text-left px-4 py-3 rounded-2xl bg-zinc-100 dark:bg-zinc-900 text-sm text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
          >
            What&apos;s on your mind, {myProfile?.displayName?.split(' ')[0] || 'friend'}?
          </button>
        </div>
        <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
          <button
            onClick={() => setComposerOpen(true)}
            className="flex-1 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 inline-flex items-center justify-center gap-1.5"
          >
            <ImagePlus className="w-4 h-4 text-purple-600" /> Photo
          </button>
          <button
            onClick={() => setComposerOpen(true)}
            className="flex-1 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 inline-flex items-center justify-center gap-1.5"
          >
            <Video className="w-4 h-4 text-pink-500" /> Video
          </button>
          <button
            onClick={() => {
              setComposerOpen(true);
              setMusicTarget('post');
            }}
            className="flex-1 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 inline-flex items-center justify-center gap-1.5"
          >
            <Music2 className="w-4 h-4 text-orange-500" /> Music
          </button>
        </div>
      </div>

      {/* Feed Filter Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 mb-5">
        {(['all', 'friends', 'drafts'] as const).map((m) => (
          <button
            key={m}
            onClick={() => setFeedMode(m)}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold capitalize transition-colors ${
              feedMode === m
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {m === 'all' ? 'Home Feed' : m === 'friends' ? 'Friends Only' : 'Drafts'}
          </button>
        ))}
      </div>

      {/* Posts Feed (strictly real data — clean empty state when none exist) */}
      {loadingPosts ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-16 px-6 text-center">
          <FileText className="w-10 h-10 mx-auto text-zinc-400 mb-3" />
          <h3 className="font-display font-bold text-lg text-zinc-900 dark:text-white">
            {feedMode === 'drafts'
              ? 'No saved drafts'
              : feedMode === 'friends'
              ? 'No friend posts yet'
              : 'Your NEXORA feed is ready'}
          </h3>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
            {feedMode === 'drafts'
              ? 'Save unfinished posts as drafts to continue editing later.'
              : 'NEXORA contains zero demo data. Create the first real post or add friends to see their updates here.'}
          </p>
          {feedMode !== 'drafts' && (
            <button
              onClick={() => setComposerOpen(true)}
              className="mt-5 px-5 py-2.5 rounded-xl nexora-gradient text-white text-sm font-semibold hover:opacity-95"
            >
              Create First Post
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {visiblePosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onOpenProfile={onOpenProfile}
              onShareToMessage={onSharePostToMessage}
            />
          ))}
        </div>
      )}

      {/* Create Post Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="font-display font-bold text-lg">Create Post</h3>
              <button onClick={() => setComposerOpen(false)} className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Avatar src={myProfile?.photoURL} name={myProfile?.displayName} size="sm" />
                <span className="text-sm font-semibold">{myProfile?.displayName}</span>
              </div>
              <select
                value={privacy}
                onChange={(e) => setPrivacy(e.target.value as 'public' | 'friends' | 'private')}
                className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
              >
                <option value="public">Public</option>
                <option value="friends">Friends Only</option>
                <option value="private">Only Me</option>
              </select>
            </div>

            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value.slice(0, 2200))}
              rows={4}
              placeholder="Write a caption, add #hashtags or @mentions..."
              className="mt-3 w-full p-3.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
            />

            {/* Inline NEXORA Gimini AI helpers */}
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => handleAiAssist('caption')}
                className="px-3 py-1.5 rounded-lg bg-purple-600/10 text-purple-700 dark:text-purple-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-purple-600/20 disabled:opacity-50"
              >
                <Wand2 className="w-3.5 h-3.5" /> {aiBusy ? 'Thinking...' : 'AI Caption'}
              </button>
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => handleAiAssist('hashtags')}
                className="px-3 py-1.5 rounded-lg bg-pink-500/10 text-pink-600 dark:text-pink-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-pink-500/20 disabled:opacity-50"
              >
                <Hash className="w-3.5 h-3.5" /> AI Hashtags
              </button>
            </div>

            {/* Uploaded media previews */}
            {uploadedUrls.length > 0 && (
              <div className="mt-4 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {uploadedUrls.map((url, idx) => (
                    <div key={url} className="relative aspect-square rounded-xl overflow-hidden bg-black">
                      {/\.(mp4|webm|mov)$/i.test(url) ? (
                        <video src={url} className={`w-full h-full object-cover filter-${filter}`} />
                      ) : (
                        <img src={url} alt="Upload preview" className={`w-full h-full object-cover filter-${filter}`} />
                      )}
                      <button
                        onClick={() => setUploadedUrls((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 ${
                        filter === f.id
                          ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950'
                          : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Location & Music */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <MapPin className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Add location tag"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setMusicTarget('post')}
                className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-left flex items-center gap-2 truncate"
              >
                <Music2 className="w-4 h-4 text-purple-600 shrink-0" />
                <span className="truncate">{postMusic ? `${postMusic.title} · ${postMusic.artist}` : 'Attach Music'}</span>
              </button>
            </div>

            {/* File upload trigger */}
            <div className="mt-4 flex items-center justify-between gap-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <label className="cursor-pointer px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4 text-purple-600" />}
                <span>{uploading ? 'Uploading...' : 'Photos / Video'}</span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleUploadPostMedia(e.target.files)}
                />
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={publishing || uploading}
                  onClick={() => handlePublishPost(true)}
                  className="px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={publishing || uploading}
                  onClick={() => handlePublishPost(false)}
                  className="px-5 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50"
                >
                  {publishing ? 'Posting...' : 'Publish'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Story Studio 2040 Full-Screen Modal (Lazy-loaded) */}
      {storyStudioOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 bg-[#07080F] text-white flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
              <p className="text-xs font-display font-semibold text-white/75">Opening Story Studio 2040...</p>
            </div>
          }
        >
          <StoryStudioModal
            initialMode={storyStudioMode}
            seedAddYoursPrompt={seedAddYours}
            seedRemixStory={seedRemix}
            onClose={() => {
              setStoryStudioOpen(false);
              setSeedAddYours(undefined);
              setSeedRemix(null);
            }}
            onOpenStory={(st) => openStoryAt(st, [st])}
            onSwitchMainDestination={(tab) => {
              if (tab === 'POST') setComposerOpen(true);
              if (tab === 'REELS') onOpenReels?.();
            }}
          />
        </Suspense>
      )}

      {/* Interactive Story Viewer Modal (Lazy-loaded) */}
      {viewerStories && viewerStories.length > 0 && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-white" />
            </div>
          }
        >
          <StoryViewerModal
            stories={viewerStories}
            initialIndex={viewerIndex}
            onClose={() => setViewerStories(null)}
            onOpenProfile={onOpenProfile}
            onTriggerAddYours={(prompt) => openStoryStudio('camera', { addYours: prompt })}
            onRemixStory={(st) => openStoryStudio('camera', { remix: st })}
          />
        </Suspense>
      )}

      {/* Music Picker Modal (Post Composer) */}
      {musicTarget && (
        <MusicLibrary
          selectedTrackId={postMusic?.trackId}
          onSelect={(t) => setPostMusic(t)}
          onClose={() => setMusicTarget(null)}
        />
      )}
    </div>
  );
}
