import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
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
  Sparkles,
  Camera,
  Archive,
  CalendarClock,
  Clock,
  Mic,
  MicOff,
  SlidersHorizontal,
  Trash2,
  Send,
} from 'lucide-react';
import {
  collection,
  addDoc,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, formatFirestoreError, handleFirestoreError, isSafeUrl, OperationType } from '../lib/firebase';
import { uploadMediaFiles, callNexoraChatGpt } from '../lib/api';
import {
  DEFAULT_FEED_PREFERENCES,
  VOICE_TO_TEXT_LANGUAGES,
  isSpeechRecognitionSupported,
  safeParseVaultJson,
  startBrowserVoiceDictation,
  type FeedPreferencesPayload,
  type ScheduledPostPayload,
  type SpeechRecognitionController,
} from '../lib/security';
import { useNexora } from '../context/NexoraContext';
import { Avatar } from './Avatar';
import { ShareNoteBar } from './ShareNoteBar';
import { PostCard } from './PostCard';
import { MusicLibrary } from './MusicLibraryModal';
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
  onOpenGroups?: () => void;
  onOpenReels?: () => void;
  externalOpenComposer?: boolean;
  onComposerHandled?: () => void;
}

export function HomeFeedView({
  onOpenProfile,
  onSharePostToMessage,
  onOpenGroups,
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
  const [feedMode, setFeedMode] = useState<'all' | 'friends' | 'drafts' | 'scheduled'>('all');
  const [visibleCount, setVisibleCount] = useState(12);
  const [posts, setPosts] = useState<PostDoc[]>([]);
  const [stories, setStories] = useState<StoryDoc[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);

  // Smart Feed Preferences (#16) & Scheduled Posts (#5)
  const [feedPrefs, setFeedPrefs] = useState<FeedPreferencesPayload>(DEFAULT_FEED_PREFERENCES);
  const [feedPrefsOpen, setFeedPrefsOpen] = useState(false);
  const [feedPrefsDraft, setFeedPrefsDraft] = useState<FeedPreferencesPayload>(DEFAULT_FEED_PREFERENCES);
  const [boostTagsInput, setBoostTagsInput] = useState('');
  const [muteKeywordsInput, setMuteKeywordsInput] = useState('');
  const [savingFeedPrefs, setSavingFeedPrefs] = useState(false);
  const appliedDefaultFeedRef = useRef(false);
  const [scheduledPosts, setScheduledPosts] = useState<Array<{ id: string; data: ScheduledPostPayload }>>([]);
  const [busyScheduleId, setBusyScheduleId] = useState<string | null>(null);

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

  // Voice-to-Text (#7) & Schedule Post (#5) in Composer
  const [dictating, setDictating] = useState(false);
  const [dictateLang, setDictateLang] = useState('en-US');
  const [interimSpeech, setInterimSpeech] = useState('');
  const dictationRef = useRef<SpeechRecognitionController | null>(null);
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleAtInput, setScheduleAtInput] = useState(() => {
    const dt = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  });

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

    const unsubVault = onSnapshot(
      query(collection(db, 'userVault', myUid, 'items'), limit(80)),
      (snap) => {
        const nextSched: Array<{ id: string; data: ScheduledPostPayload }> = [];
        for (const itemDoc of snap.docs) {
          const row = itemDoc.data() as { kind?: string; payloadJson?: string };
          if (itemDoc.id === 'feed_prefs_default' || row.kind === 'feed_prefs') {
            const parsed = safeParseVaultJson<FeedPreferencesPayload | null>(row.payloadJson, null);
            if (parsed) {
              const normalized: FeedPreferencesPayload = {
                defaultFeed: parsed.defaultFeed === 'friends' ? 'friends' : 'all',
                sortMode:
                  parsed.sortMode === 'engaging' || parsed.sortMode === 'friends_first'
                    ? parsed.sortMode
                    : 'newest',
                allowedKinds:
                  Array.isArray(parsed.allowedKinds) && parsed.allowedKinds.length > 0
                    ? parsed.allowedKinds
                    : ['text', 'photo', 'video'],
                boostedHashtags: Array.isArray(parsed.boostedHashtags) ? parsed.boostedHashtags : [],
                mutedKeywords: Array.isArray(parsed.mutedKeywords) ? parsed.mutedKeywords : [],
              };
              setFeedPrefs(normalized);
              if (!appliedDefaultFeedRef.current) {
                appliedDefaultFeedRef.current = true;
                setFeedMode(normalized.defaultFeed);
              }
            }
          } else if (row.kind === 'scheduled_post') {
            const sp = safeParseVaultJson<ScheduledPostPayload | null>(row.payloadJson, null);
            if (sp) nextSched.push({ id: itemDoc.id, data: sp });
          }
        }
        nextSched.sort((a, b) => a.data.scheduledAtMs - b.data.scheduledAtMs);
        setScheduledPosts(nextSched);
      },
      () => {}
    );

    return () => {
      unsubSharedPosts();
      unsubOwnPosts();
      unsubStories();
      unsubOwnStories();
      unsubCustomStories();
      unsubVault();
    };
  }, [myUid]);

  useEffect(() => {
    if (!composerOpen && dictating) {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setDictating(false);
      setInterimSpeech('');
    }
  }, [composerOpen, dictating]);

  useEffect(() => {
    return () => {
      dictationRef.current?.stop();
      dictationRef.current = null;
    };
  }, []);

  const friendUids = useMemo(() => new Set(getFriendUids(myUid)), [getFriendUids, myUid]);
  const blockedUids = useMemo(
    () => new Set(blocks.filter((b) => b.kind === 'block').map((b) => b.blockedUid)),
    [blocks]
  );
  const hiddenPostIds = useMemo(() => new Set(myPrivate?.hiddenPostIds || []), [myPrivate?.hiddenPostIds]);

  const visiblePosts = useMemo(() => {
    const mutedLower = feedPrefs.mutedKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean);
    const boostedLower = feedPrefs.boostedHashtags.map((t) => t.replace(/^#/, '').trim().toLowerCase()).filter(Boolean);
    const allowedSet = new Set(feedPrefs.allowedKinds.length > 0 ? feedPrefs.allowedKinds : ['text', 'photo', 'video']);

    const filtered = posts.filter((p) => {
      if (p.kind === 'reel') return false;
      if (blockedUids.has(p.authorUid)) return false;
      if (hiddenPostIds.has(p.id)) return false;
      if (feedMode === 'drafts') return p.authorUid === myUid && p.isDraft;
      if (feedMode === 'scheduled') return false;
      if (p.isDraft) return false;
      if (feedMode === 'friends' && p.authorUid !== myUid && !friendUids.has(p.authorUid)) {
        return false;
      }
      if (p.privacy === 'private' && p.authorUid !== myUid) return false;
      if (p.privacy === 'friends' && p.authorUid !== myUid && !friendUids.has(p.authorUid)) return false;

      // Smart Feed Preferences filtering (#16)
      if (!allowedSet.has(p.kind)) return false;
      if (mutedLower.length > 0 && p.authorUid !== myUid) {
        const hay = `${p.caption} ${(p.hashtags || []).join(' ')} ${p.location || ''}`.toLowerCase();
        if (mutedLower.some((kw) => hay.includes(kw))) return false;
      }
      return true;
    });

    if (feedMode === 'drafts') return filtered;

    const getMs = (p: PostDoc) =>
      (p.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;

    const hasBoostedTag = (p: PostDoc) => {
      if (boostedLower.length === 0) return false;
      const tags = (p.hashtags || []).map((t) => t.replace(/^#/, '').toLowerCase());
      const capLower = (p.caption || '').toLowerCase();
      return boostedLower.some((bt) => tags.includes(bt) || capLower.includes(`#${bt}`));
    };

    if (feedPrefs.sortMode === 'engaging') {
      return [...filtered].sort((a, b) => {
        const aBoost = hasBoostedTag(a) ? 250 : 0;
        const bBoost = hasBoostedTag(b) ? 250 : 0;
        const aScore = (a.likesCount || 0) * 2 + (a.commentsCount || 0) * 3 + (a.repostsCount || 0) * 3 + (a.savesCount || 0) * 2 + aBoost;
        const bScore = (b.likesCount || 0) * 2 + (b.commentsCount || 0) * 3 + (b.repostsCount || 0) * 3 + (b.savesCount || 0) * 2 + bBoost;
        if (bScore !== aScore) return bScore - aScore;
        return getMs(b) - getMs(a);
      });
    }

    if (feedPrefs.sortMode === 'friends_first') {
      return [...filtered].sort((a, b) => {
        const aFriend = a.authorUid === myUid || friendUids.has(a.authorUid) ? 2 : hasBoostedTag(a) ? 1 : 0;
        const bFriend = b.authorUid === myUid || friendUids.has(b.authorUid) ? 2 : hasBoostedTag(b) ? 1 : 0;
        if (bFriend !== aFriend) return bFriend - aFriend;
        return getMs(b) - getMs(a);
      });
    }

    if (boostedLower.length > 0) {
      return [...filtered].sort((a, b) => {
        const aBoost = hasBoostedTag(a) ? 1 : 0;
        const bBoost = hasBoostedTag(b) ? 1 : 0;
        if (bBoost !== aBoost) return bBoost - aBoost;
        return getMs(b) - getMs(a);
      });
    }

    return filtered;
  }, [blockedUids, feedMode, feedPrefs, friendUids, hiddenPostIds, myUid, posts]);

  const activeScheduledCount = useMemo(
    () => scheduledPosts.filter((s) => s.data.status === 'scheduled').length,
    [scheduledPosts]
  );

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
      const res = await callNexoraChatGpt({ mode, prompt: seed });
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

  const toggleDictation = () => {
    if (dictating) {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setDictating(false);
      setInterimSpeech('');
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      showToast('Voice-to-text dictation requires Chrome, Edge, or Safari speech support.', 'info');
      return;
    }
    setDictating(true);
    setInterimSpeech('');
    dictationRef.current = startBrowserVoiceDictation({
      lang: dictateLang,
      onResult: (transcript, isFinal) => {
        if (isFinal) {
          setInterimSpeech('');
          setCaption((prev) => `${prev}${prev && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : ''}${transcript}`.slice(0, 2200));
        } else {
          setInterimSpeech(transcript);
        }
      },
      onError: (msg) => {
        showToast(msg, 'info');
        setDictating(false);
        setInterimSpeech('');
      },
      onEnd: () => {
        setDictating(false);
        setInterimSpeech('');
        dictationRef.current = null;
      },
    });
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
    const cleanTrack = postMusic
      ? {
          trackId: postMusic.trackId,
          title: postMusic.title.slice(0, 160),
          artist: postMusic.artist.slice(0, 160),
          artworkUrl: (postMusic.artworkUrl || '').slice(0, 500),
          previewUrl: (postMusic.previewUrl || '').slice(0, 500),
          region: (postMusic.region || 'global').slice(0, 40),
        }
      : null;

    if (!asDraft && scheduleEnabled) {
      const scheduledMs = new Date(scheduleAtInput).getTime();
      if (!Number.isFinite(scheduledMs) || scheduledMs <= Date.now() + 30_000) {
        showToast('Choose a scheduled time at least 1 minute in the future.', 'info');
        return;
      }
      setPublishing(true);
      try {
        const schedPayload: ScheduledPostPayload = {
          kind: uploadedUrls.length === 0 ? 'text' : postKind,
          caption: trimmed,
          mediaUrls: uploadedUrls,
          filter,
          location: location.trim().slice(0, 120),
          hashtags,
          mentions,
          privacy,
          musicTrack: cleanTrack,
          scheduledAtMs: scheduledMs,
          status: 'scheduled',
        };
        await addDoc(collection(db, 'userVault', myUid, 'items'), {
          uid: myUid,
          kind: 'scheduled_post',
          title: (trimmed || 'Scheduled media post').slice(0, 120),
          payloadJson: JSON.stringify(schedPayload),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setCaption('');
        setLocation('');
        setUploadedUrls([]);
        setPostKind('text');
        setPostMusic(null);
        setFilter('none');
        setScheduleEnabled(false);
        setComposerOpen(false);
        setFeedMode('scheduled');
        showToast(`Post scheduled for ${new Date(scheduledMs).toLocaleString()}.`, 'success');
      } catch (err) {
        showToast(formatFirestoreError(err).message, 'error');
      } finally {
        setPublishing(false);
      }
      return;
    }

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
        musicTrack: cleanTrack,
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
      setScheduleEnabled(false);
      setComposerOpen(false);
      showToast(asDraft ? 'Saved to Drafts.' : 'Post published!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posts');
    } finally {
      setPublishing(false);
    }
  };

  const handlePublishScheduledNow = async (itemId: string, item: ScheduledPostPayload) => {
    if (!myUid) return;
    setBusyScheduleId(itemId);
    try {
      await addDoc(collection(db, 'posts'), {
        authorUid: myUid,
        kind: item.mediaUrls?.length ? item.kind : 'text',
        caption: (item.caption || '').slice(0, 2200),
        mediaUrls: Array.isArray(item.mediaUrls) ? item.mediaUrls : [],
        filter: item.filter || 'none',
        location: (item.location || '').slice(0, 120),
        hashtags: Array.isArray(item.hashtags) ? item.hashtags.slice(0, 15) : [],
        mentions: Array.isArray(item.mentions) ? item.mentions.slice(0, 15) : [],
        musicTrack: item.musicTrack || null,
        privacy: item.privacy || 'public',
        isDraft: false,
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        savesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'userVault', myUid, 'items', itemId), {
        payloadJson: JSON.stringify({ ...item, status: 'published' }),
        updatedAt: serverTimestamp(),
      });
      showToast('Scheduled post published now!', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setBusyScheduleId(null);
    }
  };

  const handleDeleteScheduled = async (itemId: string) => {
    if (!myUid) return;
    setBusyScheduleId(itemId);
    try {
      await deleteDoc(doc(db, 'userVault', myUid, 'items', itemId));
      showToast('Scheduled post removed.', 'info');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setBusyScheduleId(null);
    }
  };

  const openFeedPrefsModal = () => {
    setFeedPrefsDraft(feedPrefs);
    setBoostTagsInput(feedPrefs.boostedHashtags.join(', '));
    setMuteKeywordsInput(feedPrefs.mutedKeywords.join(', '));
    setFeedPrefsOpen(true);
  };

  const handleSaveFeedPrefs = async () => {
    if (!myUid) return;
    const boostedHashtags = Array.from(
      new Set(
        boostTagsInput
          .split(',')
          .map((s) => s.replace(/^#/, '').trim())
          .filter(Boolean)
          .slice(0, 15)
      )
    );
    const mutedKeywords = Array.from(
      new Set(
        muteKeywordsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20)
      )
    );
    const payload: FeedPreferencesPayload = {
      defaultFeed: feedPrefsDraft.defaultFeed,
      sortMode: feedPrefsDraft.sortMode,
      allowedKinds: feedPrefsDraft.allowedKinds.length > 0 ? feedPrefsDraft.allowedKinds : ['text', 'photo', 'video'],
      boostedHashtags,
      mutedKeywords,
    };
    setSavingFeedPrefs(true);
    try {
      await setDoc(doc(db, 'userVault', myUid, 'items', 'feed_prefs_default'), {
        uid: myUid,
        kind: 'feed_prefs',
        title: 'Smart Feed Preferences',
        payloadJson: JSON.stringify(payload),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFeedPrefs(payload);
      setFeedPrefsOpen(false);
      showToast('Smart feed preferences saved.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setSavingFeedPrefs(false);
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
      {/* NEXORA MODERN Clean Header */}
      <section className="mb-5 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200/90 dark:border-zinc-800 px-5 py-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl nexora-gradient text-white flex items-center justify-center shrink-0 shadow-sm shadow-purple-600/20">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display font-extrabold text-base sm:text-lg tracking-tight text-zinc-950 dark:text-white truncate">
              NEXORA MODERN
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              Connect. Create. Share. Discover.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenGroups && (
            <button
              type="button"
              onClick={onOpenGroups}
              className="min-h-[40px] px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-purple-500/10 text-zinc-800 dark:text-zinc-200 text-xs font-semibold transition-colors"
            >
              Groups
            </button>
          )}
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="min-h-[40px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity"
          >
            <Plus className="w-4 h-4" /> Create
          </button>
        </div>
      </section>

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

      {/* Feed Filter Segmented Tabs + Smart Feed Prefs */}
      <div className="flex items-center gap-2 mb-5">
        <div className="flex-1 flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 min-w-0 overflow-x-auto no-scrollbar">
          {(['all', 'friends', 'drafts', 'scheduled'] as const).map((m) => (
            <button
              key={m}
              onClick={() => {
                setFeedMode(m);
                setVisibleCount(12);
              }}
              className={`flex-1 min-w-[72px] py-2 px-2 rounded-lg text-xs font-semibold capitalize transition-colors inline-flex items-center justify-center gap-1 ${
                feedMode === m
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <span>{m === 'all' ? 'Home' : m === 'friends' ? 'Friends' : m === 'drafts' ? 'Drafts' : 'Scheduled'}</span>
              {m === 'scheduled' && activeScheduledCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-purple-600 text-white text-[10px] font-bold leading-none">
                  {activeScheduledCount}
                </span>
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={openFeedPrefsModal}
          title="Smart Feed Preferences"
          className="shrink-0 min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 hover:border-purple-500/50 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-purple-600" />
          <span className="hidden sm:inline">Feed Prefs</span>
        </button>
      </div>

      {/* Posts Feed / Scheduled Queue */}
      {feedMode === 'scheduled' ? (
        <div className="space-y-3">
          {scheduledPosts.length === 0 ? (
            <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-14 px-6 text-center">
              <CalendarClock className="w-10 h-10 mx-auto text-purple-500/70 mb-3" />
              <h3 className="font-display font-bold text-lg text-zinc-900 dark:text-white">No scheduled posts</h3>
              <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                Schedule posts ahead of time inside Create Post — NEXORA automatically publishes them when due.
              </p>
              <button
                type="button"
                onClick={() => {
                  setScheduleEnabled(true);
                  setComposerOpen(true);
                }}
                className="mt-5 px-5 py-2.5 rounded-xl nexora-gradient text-white text-sm font-semibold hover:opacity-95"
              >
                Schedule a Post
              </button>
            </div>
          ) : (
            scheduledPosts.map((item) => {
              const p = item.data;
              const isBusy = busyScheduleId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-600 dark:text-purple-400">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(p.scheduledAtMs).toLocaleString()}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        p.status === 'published'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : p.status === 'failed'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'bg-purple-500/15 text-purple-600 dark:text-purple-300'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap break-words">
                    {p.caption || `[${p.kind} post]`}
                  </p>
                  {p.mediaUrls?.length > 0 && (
                    <p className="text-[11px] text-zinc-500">{p.mediaUrls.length} media attachment(s) · {p.privacy}</p>
                  )}
                  {p.errorText && (
                    <p className="text-xs text-amber-600 dark:text-amber-400">{p.errorText}</p>
                  )}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    {p.status !== 'published' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handlePublishScheduledNow(item.id, p)}
                        className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Send className="w-3 h-3" /> Publish Now
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteScheduled(item.id)}
                      className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-red-500/10 text-zinc-600 dark:text-zinc-300 hover:text-red-600 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" /> {p.status === 'published' ? 'Remove' : 'Cancel'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : loadingPosts ? (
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
          {visiblePosts.slice(0, visibleCount).map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onOpenProfile={onOpenProfile}
              onShareToMessage={onSharePostToMessage}
            />
          ))}
          {visiblePosts.length > visibleCount && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 12)}
                className="px-5 py-2.5 rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                Show more posts ({visiblePosts.length - visibleCount} remaining)
              </button>
            </div>
          )}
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

            {/* Inline NEXORA ChatGPT AI helpers + Voice-to-Text Dictation (#7) */}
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
              <button
                type="button"
                onClick={toggleDictation}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  dictating
                    ? 'bg-red-600 text-white animate-pulse'
                    : 'bg-orange-500/10 text-orange-600 dark:text-orange-300 hover:bg-orange-500/20'
                }`}
              >
                {dictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {dictating ? 'Stop Dictation' : 'Voice-to-Text'}
              </button>
              <select
                value={dictateLang}
                onChange={(e) => setDictateLang(e.target.value)}
                aria-label="Voice dictation language"
                className="px-2 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium"
              >
                {VOICE_TO_TEXT_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.label}</option>
                ))}
              </select>
            </div>
            {dictating && (
              <p className="mt-1.5 text-xs text-purple-600 dark:text-purple-300 bg-purple-500/10 px-3 py-1.5 rounded-xl">
                Listening ({dictateLang})… {interimSpeech || 'Speak clearly'}
              </p>
            )}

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

            {/* Schedule for Later (#5) */}
            <div className="mt-3 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2">
              <label className="flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-purple-600" /> Schedule post for later
                </span>
                <input
                  type="checkbox"
                  checked={scheduleEnabled}
                  onChange={(e) => setScheduleEnabled(e.target.checked)}
                  className="accent-purple-600"
                />
              </label>
              {scheduleEnabled && (
                <input
                  type="datetime-local"
                  value={scheduleAtInput}
                  onChange={(e) => setScheduleAtInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none"
                />
              )}
            </div>

            {/* File upload trigger */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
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
                {!scheduleEnabled && (
                  <button
                    type="button"
                    disabled={publishing || uploading}
                    onClick={() => handlePublishPost(true)}
                    className="px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Save Draft
                  </button>
                )}
                <button
                  type="button"
                  disabled={publishing || uploading}
                  onClick={() => handlePublishPost(false)}
                  className="px-5 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50"
                >
                  {publishing
                    ? scheduleEnabled
                      ? 'Scheduling...'
                      : 'Posting...'
                    : scheduleEnabled
                      ? 'Schedule Post'
                      : 'Publish'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Smart Feed Preferences Modal (#16) */}
      {feedPrefsOpen && (
        <div
          onClick={() => setFeedPrefsOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-purple-600" /> Smart Feed Preferences
              </h3>
              <button onClick={() => setFeedPrefsOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-500">Default Feed View</p>
              <div className="grid grid-cols-2 gap-2">
                {(['all', 'friends'] as const).map((df) => (
                  <button
                    key={df}
                    type="button"
                    onClick={() => setFeedPrefsDraft((p) => ({ ...p, defaultFeed: df }))}
                    className={`py-2 rounded-xl text-xs font-semibold border ${
                      feedPrefsDraft.defaultFeed === df
                        ? 'border-purple-600 bg-purple-600/10 text-purple-700 dark:text-purple-300'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {df === 'all' ? 'Home Feed (All)' : 'Friends Only'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-500">Smart Feed Ranking</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'newest', label: 'Newest' },
                    { id: 'engaging', label: 'Most Engaging' },
                    { id: 'friends_first', label: 'Friends First' },
                  ] as const
                ).map((sm) => (
                  <button
                    key={sm.id}
                    type="button"
                    onClick={() => setFeedPrefsDraft((p) => ({ ...p, sortMode: sm.id }))}
                    className={`py-2 px-2 rounded-xl text-[11px] font-semibold border ${
                      feedPrefsDraft.sortMode === sm.id
                        ? 'border-purple-600 bg-purple-600/10 text-purple-700 dark:text-purple-300'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {sm.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-500">Post Types Shown</p>
              <div className="flex flex-wrap gap-2">
                {(['text', 'photo', 'video'] as const).map((k) => {
                  const active = feedPrefsDraft.allowedKinds.includes(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        setFeedPrefsDraft((p) => {
                          const exists = p.allowedKinds.includes(k);
                          const next = exists
                            ? p.allowedKinds.filter((x) => x !== k)
                            : [...p.allowedKinds, k];
                          return { ...p, allowedKinds: next.length ? next : [k] };
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize border ${
                        active
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                      }`}
                    >
                      {k}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-500 block">Boosted Hashtags (comma separated)</label>
              <input
                type="text"
                value={boostTagsInput}
                onChange={(e) => setBoostTagsInput(e.target.value)}
                placeholder="nepal, tech, photography, cricket"
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-500 block">Muted Keywords (comma separated)</label>
              <input
                type="text"
                value={muteKeywordsInput}
                onChange={(e) => setMuteKeywordsInput(e.target.value)}
                placeholder="spoiler, giveaway..."
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFeedPrefsOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingFeedPrefs}
                onClick={() => void handleSaveFeedPrefs()}
                className="px-4 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingFeedPrefs ? 'Saving...' : 'Save Preferences'}
              </button>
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
