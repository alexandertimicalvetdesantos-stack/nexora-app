import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  MapPin,
  Link as LinkIcon,
  Pencil,
  QrCode,
  Share2,
  Lock,
  Globe,
  UserPlus,
  UserCheck,
  UserX,
  MessageSquare,
  Phone,
  Video,
  Ban,
  Camera,
  X,
  Check,
  ArrowLeft,
  RefreshCw,
  AlertCircle,
  WifiOff,
  Loader2,
  Briefcase,
  GraduationCap,
  Home,
  Pin,
  Sparkles,
  Plus,
  Trash2,
  ShieldAlert,
  Activity,
  Image as ImageIcon,
  Film,
  AtSign,
  Bookmark,
  Users,
  Heart,
  Music,
  Play,
  Pause,
  BarChart3,
  History,
  FileText,
  Search,
  Flag,
  Award,
  Download,
  FolderPlus,
  Folder,
  LayoutGrid,
  Calendar,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import {
  compressImageFile,
  db,
  FIREBASE_PROJECT_ID,
  formatFirestoreError,
  formatLastSeen,
  formatRelativeTime,
  handleFirestoreError,
  isSafeUrl,
  OperationType,
} from '../lib/firebase';
import { searchMusicCatalogue, uploadMediaFiles } from '../lib/api';
import { computeUserAchievements } from '../lib/achievements';
import {
  safeParseVaultJson,
  type LifeMilestonePayload,
  type SavedCollectionPayload,
} from '../lib/security';
import { useNexora } from '../context/NexoraContext';
import { Avatar, VerifiedBadge } from './Avatar';
import { ShareNoteBar } from './ShareNoteBar';
import { PostCard } from './PostCard';
import {
  APP_ICON_URL,
  type MusicTrack,
  type PostDoc,
  type Profile,
  type ProfileLayoutStyle,
  type ReportCategory,
  type StoryHighlight,
} from '../types';

const THEME_COVERS: Record<Profile['theme'], string> = {
  purple: 'linear-gradient(135deg, #4C1D95 0%, #7C3AED 50%, #EC4899 100%)',
  orange: 'linear-gradient(135deg, #9A3412 0%, #F97316 55%, #EC4899 100%)',
  pink: 'linear-gradient(135deg, #831843 0%, #EC4899 55%, #7C3AED 100%)',
  slate: 'linear-gradient(135deg, #0F172A 0%, #334155 100%)',
  aurora: 'linear-gradient(135deg, #0F172A 0%, #6D28D9 35%, #EC4899 70%, #F97316 100%)',
  midnight: 'linear-gradient(135deg, #020617 0%, #1E1B4B 55%, #581C87 100%)',
};

const HIGHLIGHT_GRADIENTS = [
  'linear-gradient(135deg, #7C3AED, #EC4899)',
  'linear-gradient(135deg, #F97316, #EC4899)',
  'linear-gradient(135deg, #2563EB, #7C3AED)',
  'linear-gradient(135deg, #059669, #0EA5E9)',
  'linear-gradient(135deg, #0F172A, #7C3AED)',
];

interface ProfileViewProps {
  targetUid?: string;
  onBack?: () => void;
  onOpenProfile: (uid: string) => void;
  onStartChat: (uid: string) => void;
  onSharePostToMessage: (post: PostDoc) => void;
}

export function ProfileView({
  targetUid,
  onBack,
  onOpenProfile,
  onStartChat,
  onSharePostToMessage,
}: ProfileViewProps) {
  const {
    user,
    myPrivate,
    notes,
    sessionStartMs,
    profilesMap,
    profileStatus,
    profileError,
    firestorePermissionError,
    ensureMyProfile,
    saveMyProfilePatch,
    retryFirestore,
    bookmarks,
    onlineUids,
    lastSeenMap,
    getFriendUids,
    getMutualFriendUids,
    getFriendshipStatus,
    sendFriendRequest,
    cancelFriendRequest,
    acceptFriendRequest,
    rejectFriendRequest,
    removeFriend,
    blockUser,
    unblockUser,
    startCall,
    checkUsernameAvailable,
    friendships,
    playingTrack,
    isTrackPlaying,
    playTrackPreview,
    showToast,
  } = useNexora();

  const myUid = user?.uid || '';
  const profileUid = targetUid || myUid;
  const isOwn = profileUid === myUid;
  const [fetchedProfile, setFetchedProfile] = useState<Profile | null>(null);
  const [fetchState, setFetchState] = useState<'idle' | 'loading' | 'not_found' | 'error'>('idle');
  const [fetchErrMsg, setFetchErrMsg] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const hasProfileInMap = Boolean(profileUid && profilesMap[profileUid]);
  const profile = (profileUid ? profilesMap[profileUid] : null) || fetchedProfile || null;
  const status = getFriendshipStatus(profileUid);
  const friendUids = useMemo(() => getFriendUids(profileUid), [getFriendUids, profileUid]);
  const mutualUids = useMemo(() => (isOwn ? [] : getMutualFriendUids(profileUid)), [getMutualFriendUids, isOwn, profileUid]);

  // Clear direct-fetched profile when navigating to a different user
  useEffect(() => {
    setFetchedProfile(null);
  }, [profileUid]);

  // Direct targeted profile fetch if missing from cached map + 4s timeout safety net
  // Depends on primitive `hasProfileInMap` (NOT `profilesMap` ref) to prevent duplicate requests or timeout resets
  useEffect(() => {
    setTimedOut(false);
    setFetchErrMsg(null);
    if (!profileUid || hasProfileInMap) {
      setFetchState('idle');
      return;
    }

    let cancelled = false;
    const timeoutId = window.setTimeout(() => {
      if (!cancelled) setTimedOut(true);
    }, 4000);

    if (isOwn) {
      if (profileStatus === 'missing') {
        void ensureMyProfile();
      }
      return () => {
        cancelled = true;
        window.clearTimeout(timeoutId);
      };
    }

    // Viewing another member's profile not in the initial 80-item list
    setFetchState('loading');
    getDoc(doc(db, 'profiles', profileUid))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          setFetchedProfile(snap.data() as Profile);
          setFetchState('idle');
        } else {
          setFetchedProfile(null);
          setFetchState('not_found');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const parsed = formatFirestoreError(err);
        setFetchErrMsg(parsed.message);
        setFetchState('error');
        handleFirestoreError(err, OperationType.GET, `profiles/${profileUid}`);
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [profileUid, isOwn, profileStatus, ensureMyProfile, hasProfileInMap, retryTick]);

  const handleRetryProfile = async () => {
    setRetrying(true);
    setTimedOut(false);
    setFetchErrMsg(null);
    try {
      if (isOwn) {
        const synced = await retryFirestore();
        if (synced) {
          showToast('Profile synced with Cloud Firestore.', 'success');
        } else {
          showToast(
            profileError || `Cloud Firestore sync failed on project "${FIREBASE_PROJECT_ID}".`,
            'error'
          );
        }
      } else {
        setRetryTick((t) => t + 1);
      }
    } finally {
      window.setTimeout(() => setRetrying(false), 350);
    }
  };

  const [tab, setTab] = useState<'posts' | 'photos' | 'videos' | 'reels' | 'tagged' | 'timeline' | 'activity' | 'achievements' | 'insights' | 'saved' | 'friends'>('posts');
  const [timelineFriendUid, setTimelineFriendUid] = useState<string>('');
  const [timelineMode, setTimelineMode] = useState<'life' | 'friends'>('life');
  const [allPosts, setAllPosts] = useState<PostDoc[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const qrCardRef = useRef<HTMLDivElement | null>(null);
  const [highlightModalOpen, setHighlightModalOpen] = useState(false);
  const [viewingHighlight, setViewingHighlight] = useState<StoryHighlight | null>(null);
  const [newHighlightTitle, setNewHighlightTitle] = useState('');
  const [newHighlightGradient, setNewHighlightGradient] = useState(HIGHLIGHT_GRADIENTS[0]);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<ReportCategory>('harassment');
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [newHighlightPostIds, setNewHighlightPostIds] = useState<string[]>([]);

  // Vault-backed Life Milestones & Saved Collections (own profile)
  const [lifeMilestones, setLifeMilestones] = useState<Array<{ id: string; title: string; data: LifeMilestonePayload }>>([]);
  const [milestoneOpen, setMilestoneOpen] = useState(false);
  const [msTitle, setMsTitle] = useState('');
  const [msDesc, setMsDesc] = useState('');
  const [msDate, setMsDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [msCategory, setMsCategory] = useState<LifeMilestonePayload['category']>('milestone');
  const [msSaving, setMsSaving] = useState(false);

  const [savedFolders, setSavedFolders] = useState<Array<{ id: string; title: string; data: SavedCollectionPayload }>>([]);
  const [activeSavedFolder, setActiveSavedFolder] = useState<string>('__all__');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState<SavedCollectionPayload['color']>('purple');
  const [creatingFolder, setCreatingFolder] = useState(false);

  // Edit form fields
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [education, setEducation] = useState('');
  const [workplace, setWorkplace] = useState('');
  const [hometown, setHometown] = useState('');
  const [interestsText, setInterestsText] = useState('');
  const [location, setLocation] = useState('');
  const [website, setWebsite] = useState('');
  const [socialGithub, setSocialGithub] = useState('');
  const [socialInstagram, setSocialInstagram] = useState('');
  const [socialX, setSocialX] = useState('');
  const [socialLinkedin, setSocialLinkedin] = useState('');
  const [socialYoutube, setSocialYoutube] = useState('');
  const [theme, setTheme] = useState<Profile['theme']>('purple');
  const [profileFrame, setProfileFrame] = useState<NonNullable<Profile['profileFrame']>>('none');
  const [layoutStyle, setLayoutStyle] = useState<ProfileLayoutStyle>('classic');
  const [profileTrack, setProfileTrack] = useState<MusicTrack | null>(null);
  const [musicSearchQ, setMusicSearchQ] = useState('');
  const [musicResults, setMusicResults] = useState<MusicTrack[]>([]);
  const [musicSearching, setMusicSearching] = useState(false);
  const [visibility, setVisibility] = useState<'public' | 'friends' | 'private'>('public');
  const [friendsListPrivacy, setFriendsListPrivacy] = useState<'public' | 'friends' | 'private'>('public');
  const [activityVisibility, setActivityVisibility] = useState<'public' | 'friends' | 'private'>('friends');
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<'photoURL' | 'coverURL' | null>(null);

  // Targeted post query: only fetch this profile's posts initially (fast!),
  // and only load shared posts when user explicitly switches to Saved or Tagged tab.
  useEffect(() => {
    if (!myUid || !profileUid) return;
    let authorPosts: PostDoc[] = [];
    let sharedPosts: PostDoc[] = [];

    const sync = () => {
      const map = new Map<string, PostDoc>();
      for (const p of sharedPosts) map.set(p.id, p);
      for (const p of authorPosts) map.set(p.id, p);
      const items = Array.from(map.values());
      items.sort((a, b) => {
        const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        return bm - am;
      });
      setAllPosts(items);
    };

    const unsubs: Array<() => void> = [];

    const authorQuery = isOwn
      ? query(collection(db, 'posts'), where('authorUid', '==', profileUid), limit(40))
      : query(
          collection(db, 'posts'),
          where('authorUid', '==', profileUid),
          where('isDraft', '==', false),
          where('privacy', 'in', ['public', 'friends']),
          limit(40)
        );

    unsubs.push(
      onSnapshot(
        authorQuery,
        (snap) => {
          authorPosts = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) }));
          sync();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
      )
    );

    if (tab === 'saved' || tab === 'tagged' || tab === 'activity' || tab === 'timeline') {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'posts'),
            where('isDraft', '==', false),
            where('privacy', 'in', ['public', 'friends']),
            limit(60)
          ),
          (snap) => {
            sharedPosts = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) }));
            sync();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
        )
      );
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [myUid, profileUid, isOwn, tab, retryTick]);

  // Owner-only userVault listener for Life Milestones and Saved Folders
  useEffect(() => {
    if (!myUid || !isOwn) {
      setLifeMilestones([]);
      setSavedFolders([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'userVault', myUid, 'items'), limit(120)),
      (snap) => {
        const ms: Array<{ id: string; title: string; data: LifeMilestonePayload }> = [];
        const folders: Array<{ id: string; title: string; data: SavedCollectionPayload }> = [];
        for (const d of snap.docs) {
          const row = d.data() as { kind?: string; title?: string; payloadJson?: string };
          if (row.kind === 'life_milestone') {
            const parsed = safeParseVaultJson<LifeMilestonePayload>(row.payloadJson, {
              title: row.title || 'Milestone',
              description: '',
              dateIso: new Date().toISOString().slice(0, 10),
              category: 'milestone',
              createdAtMs: Date.now(),
            });
            ms.push({ id: d.id, title: row.title || parsed.title, data: parsed });
          } else if (row.kind === 'saved_collection') {
            const parsed = safeParseVaultJson<SavedCollectionPayload>(row.payloadJson, {
              name: row.title || 'Collection',
              color: 'purple',
              createdAtMs: Date.now(),
            });
            folders.push({ id: d.id, title: row.title || parsed.name, data: parsed });
          }
        }
        ms.sort((a, b) => (b.data.dateIso || '').localeCompare(a.data.dateIso || '') || (b.data.createdAtMs || 0) - (a.data.createdAtMs || 0));
        folders.sort((a, b) => (a.data.createdAtMs || 0) - (b.data.createdAtMs || 0));
        setLifeMilestones(ms);
        setSavedFolders(folders);
      },
      () => {}
    );
    return unsub;
  }, [isOwn, myUid]);

  const openEdit = () => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setUsername(profile.username || '');
    setBio(profile.bio || '');
    setEducation(profile.education || '');
    setWorkplace(profile.workplace || '');
    setHometown(profile.hometown || '');
    setInterestsText((profile.interests || []).join(', '));
    setLocation(profile.location || '');
    setWebsite(profile.website || '');
    setSocialGithub(profile.socialLinks?.github || '');
    setSocialInstagram(profile.socialLinks?.instagram || '');
    setSocialX(profile.socialLinks?.x || '');
    setSocialLinkedin(profile.socialLinks?.linkedin || '');
    setSocialYoutube(profile.socialLinks?.youtube || '');
    setTheme(profile.theme || 'purple');
    setProfileFrame(profile.profileFrame || 'none');
    setLayoutStyle(profile.layoutStyle || 'classic');
    setProfileTrack(profile.profileTrack || null);
    setMusicSearchQ('');
    setMusicResults([]);
    setVisibility(profile.visibility || (profile.isPrivate ? 'friends' : 'public'));
    setFriendsListPrivacy(profile.friendsListPrivacy || 'public');
    setActivityVisibility(profile.activityVisibility || 'friends');
    setEditOpen(true);
  };

  const handleSearchProfileMusic = async () => {
    if (!musicSearchQ.trim() || musicSearching) return;
    setMusicSearching(true);
    try {
      const res = await searchMusicCatalogue(musicSearchQ.trim(), 'global');
      setMusicResults((res.tracks || []).slice(0, 6));
    } catch {
      showToast('Could not search music right now.', 'error');
    } finally {
      setMusicSearching(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!myUid) return;
    const cleanUser = username.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 26);
    if (cleanUser.length < 3 || !displayName.trim()) {
      showToast('Display name and valid username (3–26 chars) are required.', 'info');
      return;
    }
    const parsedInterests = interestsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 16);

    const socialLinks = {
      ...(socialGithub.trim() ? { github: socialGithub.trim().slice(0, 200) } : {}),
      ...(socialInstagram.trim() ? { instagram: socialInstagram.trim().slice(0, 200) } : {}),
      ...(socialX.trim() ? { x: socialX.trim().slice(0, 200) } : {}),
      ...(socialLinkedin.trim() ? { linkedin: socialLinkedin.trim().slice(0, 200) } : {}),
      ...(socialYoutube.trim() ? { youtube: socialYoutube.trim().slice(0, 200) } : {}),
    };

    setSaving(true);
    try {
      const previousUsername = profile?.username || '';
      if (cleanUser !== previousUsername) {
        const availCheck = await checkUsernameAvailable(cleanUser);
        if (!availCheck.available) {
          showToast(
            availCheck.reason || `@${cleanUser} is already taken. Choose another username.`,
            'error'
          );
          setSaving(false);
          return;
        }
      }

      await saveMyProfilePatch({
        displayName: displayName.trim().slice(0, 80),
        username: cleanUser,
        bio: bio.trim().slice(0, 300),
        education: education.trim().slice(0, 140),
        workplace: workplace.trim().slice(0, 140),
        hometown: hometown.trim().slice(0, 100),
        interests: parsedInterests,
        location: location.trim().slice(0, 100),
        website: website.trim().slice(0, 200),
        socialLinks,
        theme,
        profileFrame,
        layoutStyle,
        profileTrack: profileTrack
          ? {
              trackId: profileTrack.trackId,
              title: profileTrack.title.slice(0, 160),
              artist: profileTrack.artist.slice(0, 160),
              ...(profileTrack.artworkUrl ? { artworkUrl: profileTrack.artworkUrl.slice(0, 500) } : {}),
              ...(profileTrack.previewUrl ? { previewUrl: profileTrack.previewUrl.slice(0, 500) } : {}),
              ...(profileTrack.region ? { region: profileTrack.region.slice(0, 40) } : {}),
            }
          : null,
        visibility,
        friendsListPrivacy,
        activityVisibility,
        isPrivate: visibility !== 'public',
      });

      if (cleanUser !== previousUsername) {
        await setDoc(doc(db, 'usernames', cleanUser), {
          uid: myUid,
          createdAt: serverTimestamp(),
        }).catch(() => {});
        if (previousUsername && previousUsername.length >= 3) {
          await deleteDoc(doc(db, 'usernames', previousUsername)).catch(() => {});
        }
      }

      setEditOpen(false);
      showToast('Profile saved & synced to cloud.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${myUid}`);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePinPost = async (postId: string) => {
    if (!myUid || !profile) return;
    const nextPinned = profile.pinnedPostId === postId ? '' : postId;
    try {
      await saveMyProfilePatch({ pinnedPostId: nextPinned });
      showToast(nextPinned ? 'Post pinned to top of profile.' : 'Post unpinned.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${myUid}`);
    }
  };

  const handleToggleFeaturedPost = async (postId: string) => {
    if (!myUid || !profile) return;
    const current = profile.featuredPostIds || [];
    const exists = current.includes(postId);
    const next = exists ? current.filter((id) => id !== postId) : [postId, ...current].slice(0, 6);
    try {
      await saveMyProfilePatch({ featuredPostIds: next });
      showToast(exists ? 'Removed from Featured.' : 'Added to Featured showcase.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${myUid}`);
    }
  };

  const handleCreateHighlight = async () => {
    if (!myUid || !profile) return;
    const title = newHighlightTitle.trim().slice(0, 36);
    if (!title) {
      showToast('Please enter a highlight title.', 'info');
      return;
    }
    const coverPost = allPosts.find((p) => newHighlightPostIds.includes(p.id) && p.mediaUrls?.[0]);
    const item: StoryHighlight = {
      id: `hl_${Date.now()}`,
      title,
      gradient: newHighlightGradient,
      ...(coverPost?.mediaUrls?.[0] ? { coverUrl: coverPost.mediaUrls[0] } : {}),
      storyIds: newHighlightPostIds.slice(0, 12),
      createdAtMs: Date.now(),
    };
    const nextHighlights = [item, ...(profile.highlights || [])].slice(0, 20);
    try {
      await saveMyProfilePatch({ highlights: nextHighlights });
      setNewHighlightTitle('');
      setNewHighlightPostIds([]);
      setHighlightModalOpen(false);
      showToast('Story highlight created.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${myUid}`);
    }
  };

  const handleDeleteHighlight = async (hlId: string) => {
    if (!myUid || !profile) return;
    const nextHighlights = (profile.highlights || []).filter((h) => h.id !== hlId);
    try {
      await saveMyProfilePatch({ highlights: nextHighlights });
      setViewingHighlight(null);
      showToast('Highlight removed.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${myUid}`);
    }
  };

  const handlePhotoUpload = async (field: 'photoURL' | 'coverURL', file?: File) => {
    if (!myUid || !file) return;
    setUploadingField(field);
    try {
      const compressed = await compressImageFile(
        file,
        field === 'photoURL' ? 512 : 1440,
        field === 'photoURL' ? 0.85 : 0.82
      );
      const [res] = await uploadMediaFiles([compressed]);
      if (!res?.url) {
        throw new Error('Upload completed without a valid media URL.');
      }
      await saveMyProfilePatch({ [field]: res.url });
      showToast(field === 'photoURL' ? 'Profile picture updated.' : 'Cover photo updated.', 'success');
    } catch (err) {
      const parsed = formatFirestoreError(err);
      showToast(
        parsed.isPermissionDenied || parsed.isOffline
          ? parsed.message
          : err instanceof Error
          ? err.message
          : 'Upload failed.',
        'error'
      );
    } finally {
      setUploadingField(null);
    }
  };

  const handleUseOriginalLogo = async () => {
    if (!myUid) return;
    setUploadingField('photoURL');
    try {
      await saveMyProfilePatch({ photoURL: APP_ICON_URL });
      showToast('Original NEXORA logo applied to your profile.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setUploadingField(null);
    }
  };

  if (!profile) {
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    const isStillLoading =
      !isOffline &&
      !timedOut &&
      (isOwn ? profileStatus === 'loading' && !profileError : fetchState === 'loading' || fetchState === 'idle');

    if (isStillLoading) {
      return (
        <div className="max-w-3xl mx-auto w-full space-y-4">
          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-hidden animate-pulse">
            <div className="h-36 sm:h-48 w-full bg-zinc-200 dark:bg-zinc-800" />
            <div className="px-5 sm:px-7 pb-6">
              <div className="-mt-12 w-24 h-24 rounded-full bg-zinc-300 dark:bg-zinc-700 border-4 border-white dark:border-[#131622]" />
              <div className="mt-4 h-6 w-44 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
              <div className="mt-2 h-4 w-28 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
              <div className="mt-4 h-4 w-2/3 rounded-lg bg-zinc-100 dark:bg-zinc-800/70" />
            </div>
          </div>
          <p className="text-center text-xs text-zinc-500">Syncing profile…</p>
        </div>
      );
    }

    // Own profile fallback / empty state (never endless spinner!)
    if (isOwn && user) {
      const authName =
        user.displayName ||
        user.email?.split('@')[0] ||
        (user.phoneNumber ? `Member ${user.phoneNumber.slice(-4)}` : 'NEXORA Member');
      const activeError = isOffline
        ? 'You appear to be offline. Connect to the internet and tap Retry to sync your profile.'
        : profileError ||
          (timedOut
            ? 'Profile sync took too long. Check your connection or Firestore rules and tap Retry.'
            : 'Your Firestore profile document has not been created yet.');

      return (
        <div className="max-w-3xl mx-auto w-full space-y-4">
          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            <div
              className="h-36 sm:h-44 w-full"
              style={{ background: THEME_COVERS.purple }}
            />
            <div className="px-5 sm:px-7 pb-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10">
                <div className="p-1 rounded-full bg-white dark:bg-[#131622] w-fit">
                  <Avatar src={user.photoURL || ''} name={authName} size="2xl" />
                </div>
                <button
                  onClick={handleRetryProfile}
                  disabled={retrying}
                  className="px-4 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 w-full sm:w-auto disabled:opacity-60"
                >
                  {retrying ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  {profileStatus === 'missing' ? 'Create My Profile' : 'Retry Loading Profile'}
                </button>
              </div>
              <div className="mt-4 min-w-0">
                <h1 className="font-display font-bold text-xl sm:text-2xl break-words">{authName}</h1>
                <p className="text-xs text-zinc-500 mt-0.5 break-all">
                  {user.email || user.phoneNumber || user.uid}
                </p>
              </div>
              <div className="mt-4 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                {isOffline ? (
                  <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                )}
                <div className="space-y-1 min-w-0">
                  <p className="font-semibold">Cloud profile not synced yet</p>
                  <p className="leading-relaxed break-words">{activeError}</p>
                  {activeError.toLowerCase().includes('permission') && (
                    <p className="text-[11px] opacity-85">
                      Deploy <code className="font-mono">firestore.rules</code> to Firebase project{' '}
                      <code className="font-mono">{FIREBASE_PROJECT_ID}</code> (Firestore Database → Rules).
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Other user's profile not found or error
    return (
      <div className="max-w-xl mx-auto py-12 px-4">
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center text-zinc-500">
            {isOffline ? <WifiOff className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="font-display font-bold text-lg">
              {fetchState === 'not_found'
                ? 'Profile not found'
                : isOffline
                ? 'You are offline'
                : 'Could not load profile'}
            </h2>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed break-words">
              {fetchState === 'not_found'
                ? 'This user has not completed their NEXORA profile or the account no longer exists.'
                : fetchErrMsg || 'Connection timed out while loading this profile.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {onBack && (
              <button
                onClick={onBack}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Go Back
              </button>
            )}
            <button
              onClick={handleRetryProfile}
              disabled={retrying}
              className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-purple-700 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} /> Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  const effectiveVisibility = profile.visibility || (profile.isPrivate ? 'friends' : 'public');
  const canViewPrivateContent =
    isOwn ||
    effectiveVisibility === 'public' ||
    (effectiveVisibility === 'friends' && status === 'FRIENDS');

  const friendsPrivacy = profile.friendsListPrivacy || 'public';
  const canViewFriendsList =
    isOwn || friendsPrivacy === 'public' || (friendsPrivacy === 'friends' && status === 'FRIENDS');

  const actPrivacy = profile.activityVisibility || 'friends';
  const canViewActivity =
    isOwn || actPrivacy === 'public' || (actPrivacy === 'friends' && status === 'FRIENDS');

  const savedIds = new Set(bookmarks.map((b) => b.postId));
  const rawUserPosts = allPosts.filter((p) => p.authorUid === profileUid && p.kind !== 'reel' && !p.isDraft);
  const pinnedPost = profile.pinnedPostId ? rawUserPosts.find((p) => p.id === profile.pinnedPostId) || null : null;
  const userPosts = pinnedPost
    ? [pinnedPost, ...rawUserPosts.filter((p) => p.id !== pinnedPost.id)]
    : rawUserPosts;
  const userPhotos = allPosts.filter(
    (p) => p.authorUid === profileUid && !p.isDraft && p.kind === 'photo' && (p.mediaUrls?.length || 0) > 0
  );
  const userVideos = allPosts.filter(
    (p) => p.authorUid === profileUid && !p.isDraft && (p.kind === 'video' || p.kind === 'reel') && (p.mediaUrls?.length || 0) > 0
  );
  const userReels = allPosts.filter((p) => p.authorUid === profileUid && p.kind === 'reel' && !p.isDraft);
  const featuredPosts = (profile.featuredPostIds || [])
    .map((id) => allPosts.find((p) => p.id === id && !p.isDraft))
    .filter((p): p is PostDoc => Boolean(p));
  const taggedPosts = allPosts.filter(
    (p) => !p.isDraft && (p.mentions || []).some((m) => m.toLowerCase() === `@${profile.username.toLowerCase()}`)
  );
  const savedPosts = isOwn ? allPosts.filter((p) => savedIds.has(p.id) && !p.isDraft) : [];
  const highlights = profile.highlights || [];

  // Real Friend Suggestions (other active NEXORA members not yet friends)
  const friendSuggestions = isOwn
    ? Object.values(profilesMap)
        .filter((p) => p.uid !== myUid && getFriendshipStatus(p.uid) === 'NONE')
        .slice(0, 6)
    : [];

  const isOnline = onlineUids.has(profile.uid);
  const profileShareUrl = `${window.location.origin}/?u=${encodeURIComponent(profile.username)}`;
  const activeLayout: ProfileLayoutStyle = profile.layoutStyle || 'classic';

  const profileOwnPublished = allPosts.filter((p) => p.authorUid === profileUid && !p.isDraft);
  const profileLikesSum = profileOwnPublished.reduce((acc, p) => acc + (p.likesCount || 0), 0);
  const profileCommentsSum = profileOwnPublished.reduce((acc, p) => acc + (p.commentsCount || 0), 0);
  const profileSavesSum = profileOwnPublished.reduce((acc, p) => acc + (p.savesCount || 0), 0);
  const profileNotesCount = notes.filter((n) => n.authorUid === profileUid).length;
  const createdAtMs =
    typeof profile.createdAt === 'number'
      ? profile.createdAt
      : (profile.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || Date.now();
  const accountDays = Math.max(1, Math.floor((Date.now() - createdAtMs) / 86_400_000));

  const achievementSummary = computeUserAchievements({
    postsCount: rawUserPosts.length,
    reelsCount: userReels.length,
    storiesCount: highlights.length,
    notesCount: profileNotesCount,
    friendsCount: friendUids.length,
    totalLikes: profileLikesSum,
    totalComments: profileCommentsSum,
    totalSaves: profileSavesSum,
    communitiesCount: 0,
    accountDays,
    milestonesCount: lifeMilestones.length,
    twoFactorEnabled: isOwn ? Boolean(myPrivate?.twoFactorEnabled) : false,
  });

  const handleAddLifeMilestone = async () => {
    if (!myUid || !isOwn) return;
    const cleanTitle = msTitle.trim().slice(0, 120);
    if (cleanTitle.length < 2) {
      showToast('Enter a milestone title (at least 2 characters).', 'info');
      return;
    }
    setMsSaving(true);
    try {
      const payload: LifeMilestonePayload = {
        title: cleanTitle,
        description: msDesc.trim().slice(0, 500),
        dateIso: msDate || new Date().toISOString().slice(0, 10),
        category: msCategory,
        createdAtMs: Date.now(),
      };
      await addDoc(collection(db, 'userVault', myUid, 'items'), {
        uid: myUid,
        kind: 'life_milestone',
        title: cleanTitle,
        payloadJson: JSON.stringify(payload),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setMsTitle('');
      setMsDesc('');
      setMilestoneOpen(false);
      showToast('Life milestone added to timeline.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.CREATE, `userVault/${myUid}/items`);
    } finally {
      setMsSaving(false);
    }
  };

  const handleDeleteLifeMilestone = async (id: string) => {
    if (!myUid || !isOwn) return;
    try {
      await deleteDoc(doc(db, 'userVault', myUid, 'items', id));
      showToast('Milestone removed.', 'info');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const handleCreateSavedFolder = async () => {
    if (!myUid || !isOwn) return;
    const clean = newFolderName.trim().slice(0, 40);
    if (!clean) {
      showToast('Enter a folder name.', 'info');
      return;
    }
    setCreatingFolder(true);
    try {
      const payload: SavedCollectionPayload = {
        name: clean,
        color: newFolderColor,
        createdAtMs: Date.now(),
      };
      await addDoc(collection(db, 'userVault', myUid, 'items'), {
        uid: myUid,
        kind: 'saved_collection',
        title: clean,
        payloadJson: JSON.stringify(payload),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewFolderName('');
      setActiveSavedFolder(clean);
      showToast(`Folder "${clean}" created.`, 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleDeleteSavedFolder = async (folderItemId: string, folderName: string) => {
    if (!myUid || !isOwn) return;
    try {
      const affected = bookmarks.filter((b) => (b.collectionName || 'Saved') === folderName);
      await Promise.all(
        affected.map((b) =>
          updateDoc(doc(db, 'bookmarks', b.id), { collectionName: 'Saved' }).catch(() => {})
        )
      );
      await deleteDoc(doc(db, 'userVault', myUid, 'items', folderItemId));
      if (activeSavedFolder === folderName) {
        setActiveSavedFolder('__all__');
      }
      showToast(`Deleted "${folderName}" folder; saved items moved to Saved.`, 'info');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const handleMoveBookmarkToFolder = async (postId: string, folderName: string) => {
    if (!myUid || !isOwn) return;
    const bm = bookmarks.find((b) => b.postId === postId);
    if (!bm) return;
    try {
      await updateDoc(doc(db, 'bookmarks', bm.id), {
        collectionName: folderName.slice(0, 60) || 'Saved',
      });
      showToast(`Moved to "${folderName}".`, 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const handleDownloadQrPng = async () => {
    try {
      const svgEl = qrCardRef.current?.querySelector('svg');
      if (!svgEl) {
        showToast('QR code is not ready yet.', 'info');
        return;
      }
      const xml = new XMLSerializer().serializeToString(svgEl);
      const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to render QR graphic.'));
        img.src = svgUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 820;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(svgUrl);
        return;
      }

      // Branded NEXORA card background
      const grad = ctx.createLinearGradient(0, 0, 640, 820);
      grad.addColorStop(0, '#581C87');
      grad.addColorStop(0.55, '#DB2777');
      grad.addColorStop(1, '#F97316');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 640, 820);

      // White inner card
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(44, 96, 552, 640, 36);
      ctx.fill();

      // Header text
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NEXORA', 320, 60);

      ctx.fillStyle = '#18181B';
      ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
      ctx.fillText(profile.displayName.slice(0, 28), 320, 165);

      ctx.fillStyle = '#71717A';
      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(`@${profile.username}`, 320, 200);

      // Draw QR centered
      ctx.drawImage(img, 140, 240, 360, 360);
      URL.revokeObjectURL(svgUrl);

      ctx.fillStyle = '#52525B';
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('Scan to connect on NEXORA', 320, 645);
      ctx.fillStyle = '#9333EA';
      ctx.font = '600 16px monospace';
      ctx.fillText('Connect. Create. Share. Discover.', 320, 685);

      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `nexora-${profile.username}-qr.png`;
      a.click();
      showToast('NEXORA QR card PNG downloaded.', 'success');
    } catch {
      showToast('Could not export QR PNG card.', 'error');
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full">
      {onBack && (
        <button
          onClick={onBack}
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
      )}

      {isOwn && (profileError || firestorePermissionError) && (
        <div className="mb-4 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <div className="min-w-0">
              <p className="font-semibold">Cloud profile sync warning</p>
              <p className="opacity-90 break-words">{profileError || firestorePermissionError}</p>
            </div>
          </div>
          <button
            onClick={handleRetryProfile}
            disabled={retrying}
            className="px-3 py-1.5 rounded-xl bg-amber-600 text-white font-semibold hover:bg-amber-700 inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
            Retry Loading Profile
          </button>
        </div>
      )}

      {/* MANDATORY REQUIREMENT: Share Note appears at the VERY TOP of the Profile screen, ABOVE the profile header */}
      <ShareNoteBar variant="profile" targetUid={profileUid} onOpenProfile={onOpenProfile} />

      {/* Profile Header Card (Differentiated by activeLayout) */}
      <div
        className={`rounded-3xl bg-white dark:bg-[#131622] overflow-hidden mb-6 ${
          activeLayout === 'creator_showcase'
            ? 'border-2 border-purple-500/40 shadow-lg shadow-purple-500/10'
            : activeLayout === 'bento_portfolio'
            ? 'border border-pink-500/30 shadow-sm'
            : 'border border-zinc-200 dark:border-zinc-800'
        }`}
      >
        {/* Cover Photo */}
        <div
          className={`relative w-full ${
            activeLayout === 'compact_minimal' ? 'h-24 sm:h-28' : 'h-40 sm:h-52'
          }`}
          style={{ background: THEME_COVERS[profile.theme || 'purple'] }}
        >
          {profile.coverURL && isSafeUrl(profile.coverURL) && (
            <img
              src={profile.coverURL}
              alt="Cover"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          {isOwn && (
            <label className={`cursor-pointer absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-sm ${uploadingField === 'coverURL' ? 'opacity-70 pointer-events-none' : ''}`}>
              {uploadingField === 'coverURL' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
              {uploadingField === 'coverURL' ? 'Saving…' : 'Cover'}
              <input
                type="file"
                accept="image/*"
                disabled={uploadingField !== null}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handlePhotoUpload('coverURL', file);
                }}
              />
            </label>
          )}
        </div>

        {/* Avatar + Action Row */}
        <div className="px-5 sm:px-7 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14 relative z-10">
            <div className="relative inline-block w-fit">
              <div className="p-1 rounded-full bg-white dark:bg-[#131622]">
                <Avatar
                  src={profile.photoURL}
                  name={profile.displayName}
                  size="2xl"
                  showStatus
                  isOnline={isOnline}
                  frame={profile.profileFrame || 'none'}
                />
              </div>
              {isOwn && (
                <label
                  title="Change profile picture"
                  className={`cursor-pointer absolute bottom-2 right-2 w-8 h-8 rounded-full bg-zinc-900 text-white border-2 border-white dark:border-[#131622] flex items-center justify-center hover:bg-purple-600 transition-colors ${uploadingField === 'photoURL' ? 'opacity-75 pointer-events-none' : ''}`}
                >
                  {uploadingField === 'photoURL' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingField !== null}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handlePhotoUpload('photoURL', file);
                    }}
                  />
                </label>
              )}
            </div>

            <div className="flex items-center flex-wrap gap-2">
              {isOwn ? (
                <>
                  <button
                    onClick={openEdit}
                    className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit Profile
                  </button>
                  {profile.photoURL !== APP_ICON_URL && (
                    <button
                      type="button"
                      disabled={uploadingField !== null}
                      onClick={handleUseOriginalLogo}
                      className="px-3 py-2 rounded-xl border border-purple-500/40 bg-purple-600/10 text-purple-700 dark:text-purple-300 hover:bg-purple-600/20 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                      title="Set your profile picture to the official NEXORA logo"
                    >
                      <img src={APP_ICON_URL} alt="" className="w-4 h-4 rounded object-cover" />
                      Use NEXORA Logo
                    </button>
                  )}
                  <button
                    onClick={() => setQrOpen(true)}
                    className="min-h-[36px] min-w-[36px] px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center"
                    title="QR Profile"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(profileShareUrl).catch(() => {});
                      showToast('Profile link copied.', 'success');
                    }}
                    className="min-h-[36px] min-w-[36px] px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center"
                    title="Share Profile"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  {status === 'NONE' && (
                    <button
                      onClick={() => sendFriendRequest(profile.uid)}
                      className="min-h-[38px] px-4 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Add Friend
                    </button>
                  )}
                  {status === 'REQUEST_SENT' && (
                    <div className="inline-flex items-center gap-1.5">
                      <span className="min-h-[38px] px-3 py-2 rounded-xl bg-purple-600/10 text-purple-600 dark:text-purple-300 text-xs font-semibold inline-flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5" /> Request Sent
                      </span>
                      <button
                        onClick={() => cancelFriendRequest(profile.uid)}
                        className="min-h-[38px] px-3.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold"
                      >
                        Cancel Request
                      </button>
                    </div>
                  )}
                  {status === 'REQUEST_RECEIVED' && (
                    <>
                      <button
                        onClick={() => acceptFriendRequest(profile.uid)}
                        className="min-h-[38px] px-4 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Accept Request
                      </button>
                      <button
                        onClick={() => rejectFriendRequest(profile.uid)}
                        className="min-h-[38px] px-3.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold"
                      >
                        Reject Request
                      </button>
                    </>
                  )}
                  {status === 'FRIENDS' && (
                    <div className="inline-flex items-center gap-1.5">
                      <span className="min-h-[38px] px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5" /> Friends
                      </span>
                      <button
                        onClick={() => removeFriend(profile.uid)}
                        className="min-h-[38px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1 hover:border-red-500/40 hover:text-red-500 hover:bg-red-500/5"
                      >
                        <UserX className="w-3.5 h-3.5" /> Unfriend
                      </button>
                    </div>
                  )}
                  {status === 'BLOCKED' ? (
                    <>
                      <button
                        onClick={() => unblockUser(profile.uid)}
                        className="min-h-[38px] px-3.5 py-2 rounded-xl bg-red-600/10 text-red-600 text-xs font-semibold"
                      >
                        Unblock
                      </button>
                      <button
                        onClick={() => setReportOpen(true)}
                        className="min-h-[38px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300 hover:text-red-500"
                        title="Report User"
                      >
                        <Flag className="w-3.5 h-3.5" /> Report
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => onStartChat(profile.uid)}
                        className="min-h-[38px] px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5" /> Message
                      </button>
                      <button
                        onClick={() => startCall(profile.uid, 'audio')}
                        className="min-h-[38px] min-w-[38px] p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-purple-600 hover:text-white flex items-center justify-center"
                        title="Audio Call"
                      >
                        <Phone className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => startCall(profile.uid, 'video')}
                        className="min-h-[38px] min-w-[38px] p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-pink-500 hover:text-white flex items-center justify-center"
                        title="Video Call"
                      >
                        <Video className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => blockUser(profile.uid, 'restrict')}
                        className="min-h-[38px] min-w-[38px] p-2 rounded-xl text-zinc-400 hover:text-amber-500 hover:bg-amber-500/10 flex items-center justify-center"
                        title="Restrict User"
                      >
                        <ShieldAlert className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => blockUser(profile.uid, 'block')}
                        className="min-h-[38px] px-2.5 py-2 rounded-xl text-zinc-500 hover:text-red-500 hover:bg-red-500/10 text-xs font-semibold inline-flex items-center gap-1"
                        title="Block User"
                      >
                        <Ban className="w-3.5 h-3.5" /> Block
                      </button>
                      <button
                        onClick={() => setReportOpen(true)}
                        className="min-h-[38px] px-2.5 py-2 rounded-xl text-zinc-500 hover:text-red-500 hover:bg-red-500/10 text-xs font-semibold inline-flex items-center gap-1"
                        title="Report User"
                      >
                        <Flag className="w-3.5 h-3.5" /> Report
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Identity, Bio & STRICTLY Friends Count (NEVER Followers / Following) */}
          <div className="mt-4">
            <h1 className="font-display font-extrabold text-2xl text-zinc-950 dark:text-white flex items-center gap-1.5">
              <span>{profile.displayName}</span>
              {profile.isVerified && <VerifiedBadge className="w-5 h-5" />}
            </h1>
            <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              <span>@{profile.username}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-pink-500' : 'bg-yellow-400'}`} />
                {isOnline ? 'Online' : formatLastSeen(lastSeenMap[profile.uid])}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                {profile.isPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                {profile.isPrivate ? 'Private profile' : 'Public profile'}
              </span>
            </div>

            {profile.bio && (
              <p className="mt-3 text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
                {profile.bio}
              </p>
            )}

            {/* Intro & About details */}
            <div className="mt-3 flex items-center flex-wrap gap-x-4 gap-y-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              {profile.workplace && (
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5 text-purple-500" /> {profile.workplace}
                </span>
              )}
              {profile.education && (
                <span className="inline-flex items-center gap-1">
                  <GraduationCap className="w-3.5 h-3.5 text-pink-500" /> {profile.education}
                </span>
              )}
              {profile.hometown && (
                <span className="inline-flex items-center gap-1">
                  <Home className="w-3.5 h-3.5 text-orange-500" /> From {profile.hometown}
                </span>
              )}
              {profile.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {profile.location}
                </span>
              )}
              {profile.website && isSafeUrl(profile.website) && (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-purple-600 dark:text-purple-400 hover:underline"
                >
                  <LinkIcon className="w-3.5 h-3.5" /> {profile.website.replace(/^https?:\/\//, '')}
                </a>
              )}
            </div>

            {/* Social Links */}
            {profile.socialLinks && Object.values(profile.socialLinks).some(Boolean) && (
              <div className="mt-2.5 flex items-center flex-wrap gap-2">
                {(
                  [
                    ['github', 'GitHub'],
                    ['instagram', 'Instagram'],
                    ['x', 'X'],
                    ['linkedin', 'LinkedIn'],
                    ['youtube', 'YouTube'],
                  ] as const
                ).map(([key, label]) => {
                  const raw = profile.socialLinks?.[key];
                  if (!raw) return null;
                  const href = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
                  if (!isSafeUrl(href)) return null;
                  return (
                    <a
                      key={key}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-purple-100 dark:hover:bg-purple-900/40 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 transition-colors"
                    >
                      {label} ↗
                    </a>
                  );
                })}
              </div>
            )}

            {/* Interests Chips */}
            {(profile.interests || []).length > 0 && (
              <div className="mt-3 flex items-center flex-wrap gap-1.5">
                {profile.interests!.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gradient-to-r from-purple-500/10 via-pink-500/10 to-orange-500/10 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/50"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {/* Profile Music Identity */}
            {profile.profileTrack && (
              <div className="mt-3.5 rounded-2xl bg-gradient-to-r from-purple-600/10 via-pink-500/10 to-orange-500/10 border border-purple-200/60 dark:border-purple-800/40 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {profile.profileTrack.artworkUrl && isSafeUrl(profile.profileTrack.artworkUrl) ? (
                    <img
                      src={profile.profileTrack.artworkUrl}
                      alt={profile.profileTrack.title}
                      className="w-9 h-9 rounded-xl object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-xl nexora-gradient text-white flex items-center justify-center shrink-0">
                      <Music className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                      Profile Anthem
                    </p>
                    <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                      {profile.profileTrack.title} · <span className="text-zinc-500 font-normal">{profile.profileTrack.artist}</span>
                    </p>
                  </div>
                </div>
                {profile.profileTrack.previewUrl && (
                  <button
                    type="button"
                    onClick={() => playTrackPreview(profile.profileTrack!)}
                    className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 hover:border-purple-500"
                  >
                    {playingTrack?.trackId === profile.profileTrack.trackId && isTrackPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5 text-pink-500" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 text-purple-600" /> Play
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {activeLayout === 'bento_portfolio' && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 p-2.5 border border-zinc-200/70 dark:border-zinc-800">
                  <p className="text-[10px] font-bold uppercase text-zinc-400">Level</p>
                  <p className="text-xs font-bold text-purple-600 dark:text-purple-400">
                    Lv.{achievementSummary.level} {achievementSummary.levelTitle}
                  </p>
                </div>
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 p-2.5 border border-zinc-200/70 dark:border-zinc-800">
                  <p className="text-[10px] font-bold uppercase text-zinc-400">Interactions</p>
                  <p className="text-xs font-mono font-bold">
                    {profileLikesSum + profileCommentsSum + profileSavesSum}
                  </p>
                </div>
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 p-2.5 border border-zinc-200/70 dark:border-zinc-800">
                  <p className="text-[10px] font-bold uppercase text-zinc-400">Badges</p>
                  <p className="text-xs font-mono font-bold">
                    {achievementSummary.unlockedCount}/{achievementSummary.items.length}
                  </p>
                </div>
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 p-2.5 border border-zinc-200/70 dark:border-zinc-800">
                  <p className="text-[10px] font-bold uppercase text-zinc-400">Highlights</p>
                  <p className="text-xs font-mono font-bold">{highlights.length}</p>
                </div>
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <button onClick={() => setTab('friends')} className="hover:underline">
                <span className="font-display font-bold tabular-nums text-zinc-950 dark:text-white">
                  {friendUids.length}
                </span>{' '}
                <span className="text-zinc-500 text-xs">Friends</span>
              </button>
              <div>
                <span className="font-display font-bold tabular-nums text-zinc-950 dark:text-white">
                  {userPosts.length}
                </span>{' '}
                <span className="text-zinc-500 text-xs">Posts</span>
              </div>
              <div>
                <span className="font-display font-bold tabular-nums text-zinc-950 dark:text-white">
                  {userReels.length}
                </span>{' '}
                <span className="text-zinc-500 text-xs">Reels</span>
              </div>
              <button
                type="button"
                onClick={() => setTab('achievements')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-purple-600/10 text-purple-700 dark:text-purple-300 text-xs font-semibold hover:bg-purple-600/20"
              >
                <Award className="w-3.5 h-3.5 text-amber-500" />
                Lv.{achievementSummary.level} · {achievementSummary.unlockedCount} Badges
              </button>
              {!isOwn && (
                <div className="text-xs text-zinc-500">
                  <span className="font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                    {mutualUids.length}
                  </span>{' '}
                  mutual friends
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Story Highlights Strip */}
      {canViewPrivateContent && (isOwn || highlights.length > 0) && (
        <div className="mb-5 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-orange-500" /> Story Highlights
            </span>
          </div>
          <div className="flex items-center gap-4 overflow-x-auto pb-1 no-scrollbar">
            {isOwn && (
              <button
                type="button"
                onClick={() => setHighlightModalOpen(true)}
                className="flex flex-col items-center gap-1.5 shrink-0 group"
              >
                <div className="w-16 h-16 rounded-full border-2 border-dashed border-purple-400 dark:border-purple-600 flex items-center justify-center text-purple-600 dark:text-purple-400 group-hover:bg-purple-50 dark:group-hover:bg-purple-950/40 transition-colors">
                  <Plus className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">New</span>
              </button>
            )}
            {highlights.map((hl) => (
              <button
                key={hl.id}
                type="button"
                onClick={() => setViewingHighlight(hl)}
                className="flex flex-col items-center gap-1.5 shrink-0 group"
              >
                <div
                  className="w-16 h-16 rounded-full p-0.5 shadow-sm overflow-hidden"
                  style={{ background: hl.gradient || HIGHLIGHT_GRADIENTS[0] }}
                >
                  <div className="w-full h-full rounded-full overflow-hidden border-2 border-white dark:border-[#131622] flex items-center justify-center">
                    {hl.coverUrl && isSafeUrl(hl.coverUrl) ? (
                      <img src={hl.coverUrl} alt={hl.title} className="w-full h-full object-cover" />
                    ) : (
                      <Sparkles className="w-5 h-5 text-white" />
                    )}
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 max-w-[72px] truncate">
                  {hl.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Featured Photos / Videos Showcase */}
      {canViewPrivateContent && featuredPosts.length > 0 && (
        <div className="mb-5 rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3 inline-flex items-center gap-1.5">
            <Heart className="w-3.5 h-3.5 text-pink-500" /> Featured Showcase
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {featuredPosts.map((fp) => (
              <div key={fp.id} className="relative aspect-square rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-900">
                {fp.mediaUrls?.[0] ? (
                  fp.kind === 'video' || fp.kind === 'reel' ? (
                    <video src={fp.mediaUrls[0]} className="w-full h-full object-cover" muted />
                  ) : (
                    <img src={fp.mediaUrls[0]} alt={fp.caption || 'Featured'} className="w-full h-full object-cover" />
                  )
                ) : (
                  <div className="w-full h-full p-2 flex items-center justify-center text-[10px] font-semibold text-center text-zinc-600 dark:text-zinc-300 bg-gradient-to-br from-purple-500/15 to-orange-500/15">
                    {fp.caption?.slice(0, 48) || 'Featured Post'}
                  </div>
                )}
                {isOwn && (
                  <button
                    type="button"
                    onClick={() => handleToggleFeaturedPost(fp.id)}
                    title="Remove from Featured"
                    className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white hover:bg-rose-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Content Tabs */}
      {!canViewPrivateContent ? (
        <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-14 text-center px-6">
          <Lock className="w-8 h-8 mx-auto text-zinc-400 mb-2" />
          <p className="font-display font-bold text-base">
            {effectiveVisibility === 'private' ? 'This profile is private' : 'Friends-only profile'}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Become mutual friends with {profile.displayName} to view their posts, highlights, and updates.
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-zinc-100 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 mb-5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'posts', label: 'Posts', Icon: Globe },
                { id: 'photos', label: 'Photos', Icon: ImageIcon },
                { id: 'videos', label: 'Videos', Icon: Film },
                { id: 'reels', label: 'Reels', Icon: Video },
                { id: 'tagged', label: 'Tagged', Icon: AtSign },
                { id: 'timeline', label: 'Life Timeline', Icon: History },
                { id: 'achievements', label: 'Achievements', Icon: Award },
                { id: 'activity', label: 'Activity', Icon: Activity },
                ...(isOwn ? [{ id: 'insights', label: 'Insights & Drafts', Icon: BarChart3 }] : []),
                ...(isOwn ? [{ id: 'saved', label: 'Saved', Icon: Bookmark }] : []),
                { id: 'friends', label: 'Friends', Icon: Users },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setTab(id as typeof tab)}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  tab === id
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          {tab === 'posts' && (
            userPosts.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-14 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No posts yet.
              </p>
            ) : (
              <div
                className={
                  activeLayout === 'bento_portfolio' || activeLayout === 'creator_showcase'
                    ? 'grid grid-cols-1 md:grid-cols-2 gap-4 items-start'
                    : 'space-y-5'
                }
              >
                {userPosts.map((p) => {
                  const isPinned = profile.pinnedPostId === p.id;
                  const isFeatured = (profile.featuredPostIds || []).includes(p.id);
                  return (
                    <div
                      key={p.id}
                      className={`space-y-1.5 ${
                        isPinned && (activeLayout === 'bento_portfolio' || activeLayout === 'creator_showcase')
                          ? 'md:col-span-2'
                          : ''
                      }`}
                    >
                      {(isPinned || isOwn) && (
                        <div className="flex items-center justify-between px-2 text-[11px]">
                          {isPinned ? (
                            <span className="inline-flex items-center gap-1 font-bold text-purple-600 dark:text-purple-400">
                              <Pin className="w-3 h-3" /> Pinned Post
                            </span>
                          ) : (
                            <span />
                          )}
                          {isOwn && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleTogglePinPost(p.id)}
                                className={`font-semibold hover:underline ${
                                  isPinned ? 'text-purple-600' : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                                }`}
                              >
                                {isPinned ? 'Unpin' : 'Pin'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleFeaturedPost(p.id)}
                                className={`font-semibold hover:underline ${
                                  isFeatured ? 'text-pink-600' : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                                }`}
                              >
                                {isFeatured ? 'Featured ★' : 'Feature'}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                      <PostCard post={p} onOpenProfile={onOpenProfile} onShareToMessage={onSharePostToMessage} />
                    </div>
                  );
                })}
              </div>
            )
          )}

          {tab === 'photos' && (
            userPhotos.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-14 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No photos shared yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {userPhotos.flatMap((p) =>
                  (p.mediaUrls || []).map((url, idx) => (
                    <div key={`${p.id}-${idx}`} className="aspect-square rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-900">
                      <img src={url} alt={p.caption || 'Photo'} className="w-full h-full object-cover" loading="lazy" />
                    </div>
                  ))
                )}
              </div>
            )
          )}

          {tab === 'videos' && (
            userVideos.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-14 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No videos uploaded yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {userVideos.map((v) => (
                  <div key={v.id} className="rounded-2xl overflow-hidden bg-black aspect-video relative">
                    <video src={v.mediaUrls[0]} controls className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'reels' && (
            userReels.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-14 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No reels uploaded yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {userReels.map((r) => (
                  <div key={r.id} className="aspect-[9/16] rounded-2xl overflow-hidden bg-black relative">
                    <video src={r.mediaUrls[0]} controls className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'tagged' && (
            taggedPosts.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-14 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                No tagged posts yet. Mention @{profile.username} in a post to tag.
              </p>
            ) : (
              <div className="space-y-5">
                {taggedPosts.map((p) => (
                  <PostCard key={p.id} post={p} onOpenProfile={onOpenProfile} onShareToMessage={onSharePostToMessage} />
                ))}
              </div>
            )
          )}

          {tab === 'timeline' && (() => {
            const selectedFriendId = isOwn ? (timelineFriendUid || friendUids[0] || '') : profileUid;
            const selectedFriend = profilesMap[selectedFriendId];
            const fDoc = selectedFriendId
              ? friendships.find((f) => f.members.includes(myUid) && f.members.includes(selectedFriendId))
              : undefined;
            const sharedTimelinePosts = selectedFriendId
              ? allPosts.filter((p) => {
                  if (p.isDraft) return false;
                  const authoredByFriend = p.authorUid === selectedFriendId;
                  const authoredByMe = p.authorUid === myUid;
                  const mentionsFriend =
                    selectedFriend?.username &&
                    (p.mentions || []).some((m) => m.toLowerCase() === `@${selectedFriend.username.toLowerCase()}`);
                  const mentionsMe =
                    profilesMap[myUid]?.username &&
                    (p.mentions || []).some((m) => m.toLowerCase() === `@${profilesMap[myUid].username.toLowerCase()}`);
                  return (authoredByMe && mentionsFriend) || (authoredByFriend && mentionsMe) || (authoredByFriend && p.authorUid === selectedFriendId);
                }).slice(0, 12)
              : [];

            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex p-1 rounded-xl bg-zinc-100 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setTimelineMode('life')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        timelineMode === 'life' ? 'bg-white dark:bg-zinc-800 text-purple-600 shadow-xs' : 'text-zinc-500'
                      }`}
                    >
                      NEXORA Life Timeline
                    </button>
                    <button
                      type="button"
                      onClick={() => setTimelineMode('friends')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        timelineMode === 'friends' ? 'bg-white dark:bg-zinc-800 text-purple-600 shadow-xs' : 'text-zinc-500'
                      }`}
                    >
                      Friendship Timeline
                    </button>
                  </div>
                  {timelineMode === 'life' && isOwn && (
                    <button
                      type="button"
                      onClick={() => setMilestoneOpen((v) => !v)}
                      className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Life Milestone
                    </button>
                  )}
                </div>

                {timelineMode === 'life' ? (
                  <div className="space-y-4">
                    {isOwn && milestoneOpen && (
                      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-purple-500/30 p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display font-bold text-sm">Record Life Milestone</h3>
                          <button type="button" onClick={() => setMilestoneOpen(false)} className="text-zinc-400 hover:text-zinc-600">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <input
                            value={msTitle}
                            onChange={(e) => setMsTitle(e.target.value.slice(0, 120))}
                            placeholder="Milestone title (e.g. Graduated University)"
                            className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none sm:col-span-2"
                          />
                          <input
                            type="date"
                            value={msDate}
                            onChange={(e) => setMsDate(e.target.value)}
                            className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900"
                          />
                          <select
                            value={msCategory}
                            onChange={(e) => setMsCategory(e.target.value as LifeMilestonePayload['category'])}
                            className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 font-semibold capitalize"
                          >
                            <option value="milestone">Life Milestone</option>
                            <option value="career">Career</option>
                            <option value="education">Education</option>
                            <option value="travel">Travel</option>
                            <option value="creative">Creative</option>
                            <option value="social">Social</option>
                          </select>
                          <textarea
                            value={msDesc}
                            onChange={(e) => setMsDesc(e.target.value.slice(0, 500))}
                            rows={2}
                            placeholder="Story or memory details..."
                            className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none sm:col-span-2 resize-none"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setMilestoneOpen(false)}
                            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-zinc-500"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={msSaving}
                            onClick={handleAddLifeMilestone}
                            className="px-4 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-60"
                          >
                            {msSaving ? 'Saving...' : 'Save Milestone'}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
                      <div className="relative pl-6 border-l-2 border-purple-500/30 space-y-5">
                        {lifeMilestones.map((m) => (
                          <div key={m.id} className="relative">
                            <span className="absolute -left-[31px] top-1 w-3.5 h-3.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 ring-4 ring-white dark:ring-[#131622]" />
                            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 p-3.5 flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-purple-600 dark:text-purple-400">
                                    <Calendar className="w-3 h-3" /> {m.data.dateIso}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-md bg-purple-600/10 text-purple-700 dark:text-purple-300 capitalize font-semibold">
                                    {m.data.category}
                                  </span>
                                </div>
                                <p className="text-sm font-bold mt-1">{m.data.title}</p>
                                {m.data.description && (
                                  <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 whitespace-pre-wrap">
                                    {m.data.description}
                                  </p>
                                )}
                              </div>
                              {isOwn && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLifeMilestone(m.id)}
                                  className="p-1.5 text-zinc-400 hover:text-red-500 shrink-0"
                                  aria-label="Delete milestone"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}

                        {profileOwnPublished.slice(0, 8).map((p) => (
                          <div key={p.id} className="relative">
                            <span className="absolute -left-[30px] top-1.5 w-3 h-3 rounded-full bg-orange-400 ring-4 ring-white dark:ring-[#131622]" />
                            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/40 p-3 text-xs space-y-1">
                              <div className="flex items-center justify-between text-[11px] text-zinc-500">
                                <span className="capitalize font-semibold text-pink-600 dark:text-pink-400">
                                  Shared a {p.kind}
                                </span>
                                <span>{p.createdAt ? formatRelativeTime(p.createdAt) : ''}</span>
                              </div>
                              <p className="text-zinc-800 dark:text-zinc-200 line-clamp-2">
                                {p.caption || `Published a ${p.kind} post`}
                              </p>
                            </div>
                          </div>
                        ))}

                        <div className="relative">
                          <span className="absolute -left-[31px] top-1 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-4 ring-white dark:ring-[#131622]" />
                          <div className="rounded-2xl bg-gradient-to-r from-purple-600/10 via-pink-500/10 to-orange-500/10 p-3.5 text-xs">
                            <p className="font-bold text-zinc-900 dark:text-white">
                              Joined NEXORA
                            </p>
                            <p className="text-zinc-500 mt-0.5">
                              {profile.createdAt
                                ? `Member since ${new Date(createdAtMs).toLocaleDateString()} · ${accountDays} days on NEXORA`
                                : 'Active NEXORA member'}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display font-bold text-base flex items-center gap-1.5">
                            <History className="w-4 h-4 text-purple-600" /> Friendship Timeline
                          </h3>
                          <p className="text-xs text-zinc-500">
                            Chronological milestones, tags &amp; posts with mutual friends.
                          </p>
                        </div>
                        {isOwn && friendUids.length > 0 && (
                          <select
                            value={selectedFriendId}
                            onChange={(e) => setTimelineFriendUid(e.target.value)}
                            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
                          >
                            {friendUids.map((fid) => (
                              <option key={fid} value={fid}>
                                {profilesMap[fid]?.displayName || fid}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                      {selectedFriend && (
                        <div className="rounded-2xl bg-gradient-to-r from-purple-500/10 via-pink-500/10 to-orange-500/10 p-3.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar src={selectedFriend.photoURL} name={selectedFriend.displayName} size="sm" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">
                                Friends with {selectedFriend.displayName}
                              </p>
                              <p className="text-[11px] text-zinc-500">
                                {fDoc?.createdAt ? `Connected ${formatRelativeTime(fDoc.createdAt)}` : 'Mutual NEXORA connection'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onStartChat(selectedFriend.uid)}
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 text-xs font-semibold shrink-0"
                          >
                            Message
                          </button>
                        </div>
                      )}
                    </div>

                    {!selectedFriendId ? (
                      <p className="text-sm text-zinc-500 text-center py-12 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                        Connect with mutual friends to view your shared Friendship Timeline.
                      </p>
                    ) : sharedTimelinePosts.length === 0 ? (
                      <p className="text-sm text-zinc-500 text-center py-12 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                        No shared timeline posts or tags yet with {selectedFriend?.displayName || 'this friend'}.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {sharedTimelinePosts.map((p) => (
                          <PostCard key={p.id} post={p} onOpenProfile={onOpenProfile} onShareToMessage={onSharePostToMessage} />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })()}

          {tab === 'achievements' && (
            <div className="space-y-4">
              <div className="rounded-3xl bg-gradient-to-r from-purple-700 via-pink-600 to-orange-500 p-5 text-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-white/85 inline-flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5" /> Advanced Achievement System
                    </p>
                    <h3 className="font-display font-bold text-xl mt-0.5">
                      Level {achievementSummary.level} · {achievementSummary.levelTitle}
                    </h3>
                  </div>
                  <div className="text-right font-mono">
                    <p className="text-lg font-extrabold">{achievementSummary.totalXp} XP</p>
                    <p className="text-[11px] text-white/85">Next level at {achievementSummary.nextLevelXp} XP</p>
                  </div>
                </div>
                <div className="h-2.5 rounded-full bg-black/25 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-300"
                    style={{ width: `${achievementSummary.levelProgressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-white/90">
                  <span>{achievementSummary.unlockedCount} of {achievementSummary.items.length} Badges Unlocked</span>
                  <span>{achievementSummary.platinumCount} Platinum Tiers</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {achievementSummary.items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          {item.category}
                        </span>
                        <h4 className="text-sm font-bold text-zinc-950 dark:text-white">{item.title}</h4>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold shrink-0 ${
                          item.tier === 'Platinum'
                            ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                            : item.tier === 'Gold'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                            : item.tier === 'Silver'
                            ? 'bg-zinc-300/50 text-zinc-700 dark:text-zinc-200'
                            : item.tier === 'Bronze'
                            ? 'bg-orange-500/15 text-orange-600 dark:text-orange-300'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {item.tier}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500">{item.description}</p>
                    <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-600 to-pink-500"
                        style={{ width: `${item.progressPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500">
                      <span>
                        {item.currentValue} {item.metricLabel}
                      </span>
                      <span>{item.nextTarget ? `Next tier: ${item.nextTarget}` : 'Platinum Maxed'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'insights' && isOwn && (() => {
            const ownAll = allPosts.filter((p) => p.authorUid === myUid);
            const publishedOwn = ownAll.filter((p) => !p.isDraft);
            const draftOwn = ownAll.filter((p) => p.isDraft);
            const totalLikes = publishedOwn.reduce((acc, p) => acc + (p.likesCount || 0), 0);
            const totalComments = publishedOwn.reduce((acc, p) => acc + (p.commentsCount || 0), 0);
            const totalSaves = publishedOwn.reduce((acc, p) => acc + (p.savesCount || 0), 0);

            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { label: 'Published', val: publishedOwn.length },
                    { label: 'Total Likes', val: totalLikes },
                    { label: 'Total Comments', val: totalComments },
                    { label: 'Total Saves', val: totalSaves },
                  ].map((item) => (
                    <div key={item.label} className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 text-center">
                      <p className="font-mono font-extrabold text-xl text-purple-600 dark:text-purple-400 tabular-nums">{item.val}</p>
                      <p className="text-[11px] font-semibold text-zinc-500 mt-0.5">{item.label}</p>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-zinc-500 px-1">
                  Privacy-first insights: NEXORA computes real metrics from your posts without tracking or inventing profile visitors.
                </p>
                <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
                  <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-orange-500" /> Saved Drafts ({draftOwn.length})
                  </h3>
                  {draftOwn.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-4 text-center">
                      No saved drafts yet. Save drafts from the post composer or Smart Post Scheduler.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {draftOwn.map((d) => (
                        <div key={d.id} className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <p className="text-xs text-zinc-800 dark:text-zinc-200 line-clamp-2 flex-1">
                            {d.caption || `(${d.kind} draft)`}
                          </p>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                await updateDoc(doc(db, 'posts', d.id), { isDraft: false, updatedAt: serverTimestamp() });
                                showToast('Draft published!', 'success');
                              }}
                              className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-[11px] font-semibold"
                            >
                              Publish Now
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteDoc(doc(db, 'posts', d.id));
                                showToast('Draft deleted.', 'info');
                              }}
                              className="p-1.5 text-zinc-400 hover:text-red-500"
                              aria-label="Delete draft"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {tab === 'activity' && (
            !canViewActivity ? (
              <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-14 text-center px-6">
                <Lock className="w-7 h-7 mx-auto text-zinc-400 mb-2" />
                <p className="text-sm font-semibold">Activity is hidden by {profile.displayName}'s privacy settings.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {[
                    { label: 'Posts', val: rawUserPosts.length },
                    { label: 'Reels', val: userReels.length },
                    { label: 'Photos', val: userPhotos.length },
                    { label: 'Notes', val: profileNotesCount },
                    { label: 'Friends', val: friendUids.length },
                    { label: isOwn ? 'Saved Items' : 'Highlights', val: isOwn ? savedPosts.length : highlights.length },
                  ].map((s) => (
                    <div key={s.label} className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 text-center">
                      <div className="text-xl font-black font-mono tabular-nums text-purple-600 dark:text-purple-400">{s.val}</div>
                      <div className="text-[11px] font-semibold text-zinc-500 mt-0.5">{s.label}</div>
                    </div>
                  ))}
                </div>

                <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold uppercase tracking-wider text-zinc-500">
                      Personal Activity Dashboard
                    </span>
                    {isOwn && (
                      <span className="font-mono text-[11px] text-purple-600 dark:text-purple-400">
                        Session: {Math.max(1, Math.floor((Date.now() - sessionStartMs) / 60000))}m active
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60">
                      <p className="font-mono font-bold text-base text-pink-500">{profileLikesSum}</p>
                      <p className="text-[10px] text-zinc-500">Likes Received</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60">
                      <p className="font-mono font-bold text-base text-purple-600">{profileCommentsSum}</p>
                      <p className="text-[10px] text-zinc-500">Comments</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60">
                      <p className="font-mono font-bold text-base text-orange-500">{profileSavesSum}</p>
                      <p className="text-[10px] text-zinc-500">Saves</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Recent Activity & Mentions ({actPrivacy})
                  </div>
                  {[...rawUserPosts.slice(0, 5).map((p) => ({ kind: 'post' as const, p })), ...taggedPosts.slice(0, 5).map((p) => ({ kind: 'mention' as const, p }))].length === 0 ? (
                    <p className="text-xs text-zinc-500 py-6 text-center">No recent activity yet.</p>
                  ) : (
                    [...rawUserPosts.slice(0, 5).map((p) => ({ kind: 'post' as const, p })), ...taggedPosts.slice(0, 5).map((p) => ({ kind: 'mention' as const, p }))].map(
                      ({ kind, p }) => (
                        <div key={`${kind}-${p.id}`} className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 text-xs">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${kind === 'post' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300' : 'bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300'}`}>
                            {kind === 'post' ? 'Posted' : 'Mentioned'}
                          </span>
                          <span className="text-zinc-700 dark:text-zinc-200 line-clamp-2 flex-1">
                            {p.caption || `Shared a ${p.kind}`}
                          </span>
                        </div>
                      )
                    )
                  )}
                </div>
              </div>
            )
          )}

          {tab === 'saved' && isOwn && (() => {
            const folderNamesSet = new Set<string>(['Saved']);
            for (const f of savedFolders) folderNamesSet.add(f.data.name || f.title);
            for (const bm of bookmarks) folderNamesSet.add(bm.collectionName || 'Saved');
            const allFolderNames = Array.from(folderNamesSet);
            const bookmarkByPostId = new Map(bookmarks.map((b) => [b.postId, b]));
            const filteredSavedPosts =
              activeSavedFolder === '__all__'
                ? savedPosts
                : savedPosts.filter((p) => (bookmarkByPostId.get(p.id)?.collectionName || 'Saved') === activeSavedFolder);

            return (
              <div className="space-y-4">
                <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
                      <Folder className="w-4 h-4 text-purple-600" /> Post Collections &amp; Saved Folders
                    </h3>
                    <span className="text-[11px] text-zinc-500 font-mono">
                      {savedPosts.length} saved · {allFolderNames.length} folders
                    </span>
                  </div>

                  {/* Create new folder row */}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value.slice(0, 40))}
                      placeholder="New collection folder (e.g. Recipes, Design)"
                      className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
                    />
                    <select
                      value={newFolderColor}
                      onChange={(e) => setNewFolderColor(e.target.value as SavedCollectionPayload['color'])}
                      className="px-2.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold capitalize"
                      aria-label="Folder color"
                    >
                      <option value="purple">Purple</option>
                      <option value="pink">Pink</option>
                      <option value="orange">Orange</option>
                      <option value="blue">Blue</option>
                      <option value="emerald">Emerald</option>
                    </select>
                    <button
                      type="button"
                      disabled={creatingFolder || !newFolderName.trim()}
                      onClick={handleCreateSavedFolder}
                      className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <FolderPlus className="w-3.5 h-3.5" /> Create
                    </button>
                  </div>

                  {/* Folder filter chips */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveSavedFolder('__all__')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        activeSavedFolder === '__all__'
                          ? 'nexora-gradient text-white'
                          : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      All ({savedPosts.length})
                    </button>
                    {allFolderNames.map((fname) => {
                      const count = savedPosts.filter(
                        (p) => (bookmarkByPostId.get(p.id)?.collectionName || 'Saved') === fname
                      ).length;
                      const customDoc = savedFolders.find((f) => (f.data.name || f.title) === fname);
                      return (
                        <div key={fname} className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setActiveSavedFolder(fname)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                              activeSavedFolder === fname
                                ? 'nexora-gradient text-white'
                                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                            }`}
                          >
                            {fname} ({count})
                          </button>
                          {customDoc && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedFolder(customDoc.id, fname)}
                              title={`Delete ${fname} folder`}
                              className="p-1 text-zinc-400 hover:text-red-500"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {filteredSavedPosts.length === 0 ? (
                  <p className="text-sm text-zinc-500 text-center py-14 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                    {savedPosts.length === 0
                      ? 'No saved posts yet. Bookmark any post or reel to organize it into collections.'
                      : `No saved posts in "${activeSavedFolder}" yet.`}
                  </p>
                ) : (
                  <div className="space-y-4">
                    {filteredSavedPosts.map((p) => {
                      const currentFolder = bookmarkByPostId.get(p.id)?.collectionName || 'Saved';
                      return (
                        <div key={p.id} className="space-y-1.5">
                          <div className="flex items-center justify-between px-2 text-[11px]">
                            <span className="inline-flex items-center gap-1 font-semibold text-purple-600 dark:text-purple-400">
                              <Folder className="w-3 h-3" /> Folder: {currentFolder}
                            </span>
                            <select
                              value={currentFolder}
                              onChange={(e) => void handleMoveBookmarkToFolder(p.id, e.target.value)}
                              className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-[11px] font-semibold"
                              aria-label="Move saved post to folder"
                            >
                              {allFolderNames.map((fn) => (
                                <option key={fn} value={fn}>
                                  Move to: {fn}
                                </option>
                              ))}
                            </select>
                          </div>
                          <PostCard post={p} onOpenProfile={onOpenProfile} onShareToMessage={onSharePostToMessage} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {tab === 'friends' && (
            <div className="space-y-5">
              {!canViewFriendsList ? (
                <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-14 text-center px-6">
                  <Lock className="w-7 h-7 mx-auto text-zinc-400 mb-2" />
                  <p className="text-sm font-semibold">
                    {profile.displayName}'s friends list is restricted ({friendsPrivacy}).
                  </p>
                </div>
              ) : friendUids.length === 0 ? (
                <p className="text-sm text-zinc-500 text-center py-10 rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800">
                  No friends added yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {friendUids.map((fid) => {
                    const fp = profilesMap[fid];
                    if (!fp) return null;
                    return (
                      <div
                        key={fid}
                        className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-3.5 flex items-center justify-between"
                      >
                        <div onClick={() => onOpenProfile(fid)} className="flex items-center gap-3 cursor-pointer min-w-0">
                          <Avatar src={fp.photoURL} name={fp.displayName} size="md" showStatus isOnline={onlineUids.has(fid)} />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{fp.displayName}</p>
                            <p className="text-xs text-zinc-500 truncate">@{fp.username}</p>
                          </div>
                        </div>
                        {isOwn && (
                          <button
                            onClick={() => removeFriend(fid)}
                            title="Remove Friend"
                            className="p-2 text-zinc-400 hover:text-red-500"
                          >
                            <UserX className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Real Friend Suggestions (own profile) */}
              {isOwn && friendSuggestions.length > 0 && (
                <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                    People You May Know
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {friendSuggestions.map((sp) => (
                      <div
                        key={sp.uid}
                        className="flex items-center justify-between gap-2 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 p-3"
                      >
                        <div onClick={() => onOpenProfile(sp.uid)} className="flex items-center gap-2.5 cursor-pointer min-w-0">
                          <Avatar src={sp.photoURL} name={sp.displayName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{sp.displayName}</p>
                            <p className="text-[11px] text-zinc-500 truncate">@{sp.username}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => sendFriendRequest(sp.uid)}
                          className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-[11px] font-semibold shrink-0 inline-flex items-center gap-1"
                        >
                          <UserPlus className="w-3 h-3" /> Add
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Edit Profile Modal (Full Intro, About, Social Links, 6 Themes & Granular Privacy) */}
      {editOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg">Edit Profile & Privacy</h3>
              <button onClick={() => setEditOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              {/* Profile Picture / NEXORA Logo Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={profile.photoURL} name={profile.displayName} size="md" frame={profileFrame} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Profile Photo / Logo</p>
                    <p className="text-[11px] text-zinc-500 truncate">Upload custom photo or apply official NEXORA logo</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className={`cursor-pointer px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-[11px] font-semibold inline-flex items-center gap-1 ${uploadingField === 'photoURL' ? 'opacity-60 pointer-events-none' : ''}`}>
                    {uploadingField === 'photoURL' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3" />}
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingField !== null}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handlePhotoUpload('photoURL', file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={uploadingField !== null}
                    onClick={handleUseOriginalLogo}
                    className="px-3 py-1.5 rounded-xl bg-purple-600/10 text-purple-700 dark:text-purple-300 border border-purple-500/30 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-purple-600/20 disabled:opacity-60"
                  >
                    <img src={APP_ICON_URL} alt="" className="w-3.5 h-3.5 rounded object-cover" />
                    Use Original NEXORA Logo
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-zinc-500">Display Name</span>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-zinc-500">Username</span>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-xs font-medium text-zinc-500">Bio</span>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value.slice(0, 300))}
                  rows={2}
                  className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none resize-none"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-zinc-500">Workplace</span>
                  <input
                    value={workplace}
                    onChange={(e) => setWorkplace(e.target.value)}
                    placeholder="e.g. Designer at Studio"
                    className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-zinc-500">Education</span>
                  <input
                    value={education}
                    onChange={(e) => setEducation(e.target.value)}
                    placeholder="e.g. Tribhuvan University"
                    className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-zinc-500">Current City / Location</span>
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Kathmandu, Nepal"
                    className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-zinc-500">Hometown</span>
                  <input
                    value={hometown}
                    onChange={(e) => setHometown(e.target.value)}
                    placeholder="e.g. Pokhara"
                    className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-xs font-medium text-zinc-500">Interests (comma-separated)</span>
                <input
                  value={interestsText}
                  onChange={(e) => setInterestsText(e.target.value)}
                  placeholder="Photography, Music, Coding, Travel, Cricket"
                  className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-zinc-500">Website (https://...)</span>
                <input
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 focus:outline-none"
                />
              </label>

              {/* Social Links */}
              <div className="pt-1">
                <span className="text-xs font-semibold text-zinc-500 block mb-1.5">Social Links</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={socialInstagram} onChange={(e) => setSocialInstagram(e.target.value)} placeholder="Instagram URL" className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none" />
                  <input value={socialX} onChange={(e) => setSocialX(e.target.value)} placeholder="X / Twitter URL" className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none" />
                  <input value={socialYoutube} onChange={(e) => setSocialYoutube(e.target.value)} placeholder="YouTube URL" className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none" />
                  <input value={socialGithub} onChange={(e) => setSocialGithub(e.target.value)} placeholder="GitHub URL" className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none" />
                  <input value={socialLinkedin} onChange={(e) => setSocialLinkedin(e.target.value)} placeholder="LinkedIn URL" className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none sm:col-span-2" />
                </div>
              </div>

              {/* 6 Theme Presets */}
              <div>
                <span className="text-xs font-medium text-zinc-500 block mb-1.5">Profile Theme</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['purple', 'orange', 'pink', 'slate', 'aurora', 'midnight'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTheme(t)}
                      className={`py-2 rounded-xl text-xs font-semibold capitalize border flex items-center justify-center gap-1.5 ${
                        theme === t ? 'border-purple-600 bg-purple-600/10 text-purple-600 dark:text-purple-300' : 'border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      <span className="w-3 h-3 rounded-full" style={{ background: THEME_COVERS[t] }} />
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Animated Profile Frame Picker */}
              <div>
                <span className="text-xs font-medium text-zinc-500 block mb-1.5">Animated Profile Frame</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {(['none', 'aurora', 'solar', 'prism', 'cosmos'] as const).map((fr) => (
                    <button
                      key={fr}
                      type="button"
                      onClick={() => setProfileFrame(fr)}
                      className={`py-2 px-1 rounded-xl text-[11px] font-semibold capitalize border ${
                        profileFrame === fr
                          ? 'border-pink-500 bg-pink-500/10 text-pink-600 dark:text-pink-300'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {fr}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Profile Layout Selector */}
              <div>
                <span className="text-xs font-medium text-zinc-500 inline-flex items-center gap-1 mb-1.5">
                  <LayoutGrid className="w-3.5 h-3.5 text-purple-500" /> Custom Profile Layout
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['classic', 'Classic Feed', 'Standard banner + single-column feed'],
                      ['creator_showcase', 'Creator Showcase', 'Highlighted border + 2-column grid'],
                      ['compact_minimal', 'Compact Minimal', 'Slim banner + clean compact density'],
                      ['bento_portfolio', 'Bento Portfolio', 'Metric bento tiles + 2-column showcase'],
                    ] as const
                  ).map(([id, label, desc]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLayoutStyle(id)}
                      className={`p-2.5 rounded-xl text-left border transition-colors ${
                        layoutStyle === id
                          ? 'border-purple-600 bg-purple-600/10 text-purple-700 dark:text-purple-300'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <p className="text-xs font-bold">{label}</p>
                      <p className="text-[10px] opacity-80">{desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Profile Music Identity Picker */}
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">Profile Music Identity</span>
                  {profileTrack && (
                    <button
                      type="button"
                      onClick={() => setProfileTrack(null)}
                      className="text-[11px] font-semibold text-rose-500 hover:underline"
                    >
                      Remove Track
                    </button>
                  )}
                </div>
                {profileTrack && (
                  <div className="px-3 py-2 rounded-xl bg-purple-500/10 text-xs font-medium flex items-center justify-between gap-2">
                    <span className="truncate">{profileTrack.title} — {profileTrack.artist}</span>
                  </div>
                )}
                <div className="flex gap-1.5">
                  <input
                    value={musicSearchQ}
                    onChange={(e) => setMusicSearchQ(e.target.value)}
                    placeholder="Search a song for your profile..."
                    className="flex-1 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSearchProfileMusic}
                    disabled={musicSearching || !musicSearchQ.trim()}
                    className="px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    {musicSearching ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />} Find
                  </button>
                </div>
                {musicResults.length > 0 && (
                  <div className="max-h-32 overflow-y-auto space-y-1">
                    {musicResults.map((tr) => (
                      <button
                        key={tr.trackId}
                        type="button"
                        onClick={() => {
                          setProfileTrack(tr);
                          setMusicResults([]);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 hover:bg-purple-500/15 text-left text-xs truncate"
                      >
                        {tr.title} · <span className="text-zinc-500">{tr.artist}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Granular Privacy Controls */}
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block">
                  <span className="text-[11px] font-semibold text-zinc-500">Profile Visibility</span>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as 'public' | 'friends' | 'private')}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
                  >
                    <option value="public">Public</option>
                    <option value="friends">Friends Only</option>
                    <option value="private">Private (Only Me)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-zinc-500">Friends List</span>
                  <select
                    value={friendsListPrivacy}
                    onChange={(e) => setFriendsListPrivacy(e.target.value as 'public' | 'friends' | 'private')}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
                  >
                    <option value="public">Public</option>
                    <option value="friends">Friends Only</option>
                    <option value="private">Private (Only Me)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-zinc-500">Activity Tab</span>
                  <select
                    value={activityVisibility}
                    onChange={(e) => setActivityVisibility(e.target.value as 'public' | 'friends' | 'private')}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
                  >
                    <option value="public">Public</option>
                    <option value="friends">Friends Only</option>
                    <option value="private">Private (Only Me)</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setEditOpen(false)} className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500">
                Cancel
              </button>
              <button
                disabled={saving}
                onClick={handleSaveProfile}
                className="px-5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Story Highlight Modal */}
      {highlightModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">New Story Highlight</h3>
              <button onClick={() => setHighlightModalOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-zinc-500">Collection Title</span>
              <input
                value={newHighlightTitle}
                onChange={(e) => setNewHighlightTitle(e.target.value.slice(0, 36))}
                placeholder="e.g. Travels, Mountains, Memories"
                className="mt-1 w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none"
              />
            </label>
            <div>
              <span className="text-xs font-medium text-zinc-500 block mb-1.5">Cover Ring Gradient</span>
              <div className="flex items-center gap-2">
                {HIGHLIGHT_GRADIENTS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setNewHighlightGradient(g)}
                    className={`w-9 h-9 rounded-full border-2 ${newHighlightGradient === g ? 'border-zinc-950 dark:border-white scale-110' : 'border-transparent'}`}
                    style={{ background: g }}
                  />
                ))}
              </div>
            </div>
            {userPhotos.length > 0 && (
              <div>
                <span className="text-xs font-medium text-zinc-500 block mb-1.5">Include Photos ({newHighlightPostIds.length} selected)</span>
                <div className="grid grid-cols-4 gap-2 max-h-40 overflow-y-auto">
                  {userPhotos.slice(0, 12).map((p) => {
                    const checked = newHighlightPostIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setNewHighlightPostIds((prev) =>
                            checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                          )
                        }
                        className={`relative aspect-square rounded-xl overflow-hidden border-2 ${checked ? 'border-purple-600' : 'border-transparent'}`}
                      >
                        <img src={p.mediaUrls[0]} alt="" className="w-full h-full object-cover" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setHighlightModalOpen(false)} className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500">
                Cancel
              </button>
              <button onClick={handleCreateHighlight} className="px-5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold">
                Save Highlight
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Story Highlight Modal */}
      {viewingHighlight && (
        <div onClick={() => setViewingHighlight(null)} className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">{viewingHighlight.title}</h3>
              <div className="flex items-center gap-1">
                {isOwn && (
                  <button
                    type="button"
                    onClick={() => handleDeleteHighlight(viewingHighlight.id)}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                    title="Delete Highlight"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button onClick={() => setViewingHighlight(null)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {viewingHighlight.storyIds.length === 0 ? (
              <div
                className="h-56 rounded-2xl flex items-center justify-center text-white font-display font-bold text-xl"
                style={{ background: viewingHighlight.gradient || HIGHLIGHT_GRADIENTS[0] }}
              >
                {viewingHighlight.title}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 max-h-80 overflow-y-auto">
                {viewingHighlight.storyIds.map((sid) => {
                  const p = allPosts.find((x) => x.id === sid);
                  if (!p?.mediaUrls?.[0]) return null;
                  return (
                    <img key={sid} src={p.mediaUrls[0]} alt={p.caption || ''} className="aspect-square rounded-2xl object-cover w-full" />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Branded QR Profile Sharing Modal */}
      {qrOpen && (
        <div onClick={() => setQrOpen(false)} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-2xl"
          >
            <div className="bg-gradient-to-r from-purple-700 via-pink-600 to-orange-500 p-5 text-white text-center relative">
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="absolute top-3 right-3 p-1.5 rounded-full bg-black/25 hover:bg-black/40 text-white"
                aria-label="Close QR modal"
              >
                <X className="w-4 h-4" />
              </button>
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/85">NEXORA Profile Pass</p>
              <div className="mt-2 flex flex-col items-center">
                <Avatar src={profile.photoURL} name={profile.displayName} size="lg" />
                <h3 className="font-display font-bold text-lg mt-2 inline-flex items-center gap-1">
                  {profile.displayName} {profile.isVerified && <VerifiedBadge className="w-4 h-4" />}
                </h3>
                <p className="text-xs text-white/85">@{profile.username}</p>
              </div>
            </div>

            <div className="p-6 text-center space-y-4">
              <div ref={qrCardRef} className="inline-block p-4 rounded-2xl bg-white shadow-inner border border-zinc-200">
                <QRCodeSVG value={profileShareUrl} size={184} fgColor="#18181B" />
              </div>
              <p className="text-[11px] text-zinc-500">
                Scan with any camera or share your NEXORA link to connect instantly.
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(profileShareUrl).catch(() => {});
                    showToast('Profile link copied.', 'success');
                  }}
                  className="py-2.5 px-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900"
                >
                  Copy Link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.share) {
                      navigator.share({
                        title: `${profile.displayName} on NEXORA`,
                        text: `Connect with @${profile.username} on NEXORA`,
                        url: profileShareUrl,
                      }).catch(() => {});
                    } else {
                      navigator.clipboard?.writeText(profileShareUrl).catch(() => {});
                      showToast('Profile link copied to share.', 'success');
                    }
                  }}
                  className="py-2.5 px-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadQrPng()}
                  className="py-2.5 px-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> PNG
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Report User Modal */}
      {reportOpen && !isOwn && (
        <div onClick={() => setReportOpen(false)} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg flex items-center gap-2">
                <Flag className="w-4 h-4 text-red-500" /> Report {profile.displayName}
              </h3>
              <button onClick={() => setReportOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <span className="text-[11px] font-semibold text-zinc-500 block mb-1.5">Category</span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['harassment', 'Harassment'],
                    ['spam', 'Spam'],
                    ['hate_speech', 'Hate Speech'],
                    ['scam', 'Scam / Impersonation'],
                    ['violence', 'Violence'],
                    ['misinformation', 'Misinformation'],
                    ['other', 'Other'],
                  ] as const
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setReportCategory(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      reportCategory === cat
                        ? 'bg-red-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-zinc-500">
              Reports are stored securely in Firestore for moderation review. Describe why you are reporting this account:
            </p>
            <textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value.slice(0, 400))}
              rows={3}
              placeholder="e.g. Harassment, spam, impersonation, or safety concern..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reporting || reportReason.trim().length < 3}
                onClick={async () => {
                  if (!myUid || reportReason.trim().length < 3) return;
                  setReporting(true);
                  try {
                    await addDoc(collection(db, 'reports'), {
                      reporterUid: myUid,
                      targetType: 'user',
                      targetId: profile.uid,
                      category: reportCategory,
                      reason: reportReason.trim().slice(0, 400),
                      status: 'open',
                      createdAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    });
                    setReportReason('');
                    setReportOpen(false);
                    showToast('Report submitted for moderation review.', 'success');
                  } catch (err) {
                    showToast(formatFirestoreError(err).message, 'error');
                    handleFirestoreError(err, OperationType.CREATE, 'reports');
                  } finally {
                    setReporting(false);
                  }
                }}
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {reporting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
