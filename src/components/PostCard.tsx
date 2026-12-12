import { memo, useEffect, useRef, useState } from 'react';
import {
  Heart,
  MessageCircle,
  Repeat2,
  Bookmark,
  Share2,
  MoreHorizontal,
  MapPin,
  Music2,
  Play,
  Pause,
  Send,
  Trash2,
  Pencil,
  Flag,
  EyeOff,
  Languages,
  ChevronLeft,
  ChevronRight,
  Download,
  X,
  Folder,
  FolderPlus,
} from 'lucide-react';
import {
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
  addDoc,
  getDoc,
  getDocs,
  collection,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
  increment,
  arrayUnion,
} from 'firebase/firestore';
import { db, formatFirestoreError, formatRelativeTime, handleFirestoreError, isSafeUrl, OperationType } from '../lib/firebase';
import { callNexoraChatGpt } from '../lib/api';
import { safeParseVaultJson, type SavedCollectionPayload } from '../lib/security';
import { useNexora } from '../context/NexoraContext';
import { Avatar, VerifiedBadge } from './Avatar';
import type { CommentDoc, PostDoc, ReportCategory } from '../types';

interface PostCardProps {
  post: PostDoc;
  onOpenProfile: (uid: string) => void;
  onShareToMessage?: (post: PostDoc) => void;
}

// Fast in-memory cache of like checks per session to eliminate N+1 Firestore reads on tab switches
const likedStatusCache = new Map<string, boolean>();

export const PostCard = memo(function PostCard({ post, onOpenProfile, onShareToMessage }: PostCardProps) {
  const {
    user,
    myProfile,
    profilesMap,
    onlineUids,
    bookmarks,
    playingTrack,
    isTrackPlaying,
    playTrackPreview,
    createNotification,
    showToast,
  } = useNexora();

  const myUid = user?.uid || '';
  const author = profilesMap[post.authorUid];
  const isOwner = myUid === post.authorUid;
  const bookmarkId = `${myUid}__${post.id}`;
  const isSaved = bookmarks.some((b) => b.id === bookmarkId);

  const likeCacheKey = `${myUid}__${post.id}`;
  const [liked, setLiked] = useState<boolean>(() => likedStatusCache.get(likeCacheKey) ?? false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editCaption, setEditCaption] = useState(post.caption);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<CommentDoc[]>([]);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<CommentDoc | null>(null);
  const [mediaIdx, setMediaIdx] = useState(0);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [translated, setTranslated] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<ReportCategory>('spam');
  const [reportReason, setReportReason] = useState('');
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [savedFolders, setSavedFolders] = useState<string[]>(['Saved', 'Favorites', 'Inspiration']);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const currentBookmark = bookmarks.find((b) => b.id === bookmarkId);

  useEffect(() => {
    if (!myUid) return;
    if (likedStatusCache.has(likeCacheKey)) {
      setLiked(likedStatusCache.get(likeCacheKey) === true);
      return;
    }
    if ((post.likesCount || 0) === 0) {
      likedStatusCache.set(likeCacheKey, false);
      setLiked(false);
      return;
    }
    let cancelled = false;
    getDoc(doc(db, 'posts', post.id, 'likes', myUid))
      .then((snap) => {
        if (cancelled) return;
        const exists = snap.exists();
        likedStatusCache.set(likeCacheKey, exists);
        setLiked(exists);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [likeCacheKey, myUid, post.id, post.likesCount]);

  useEffect(() => {
    if (!commentsOpen) return;
    const q = query(collection(db, 'posts', post.id, 'comments'), limit(80));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentDoc, 'id'>) }));
        list.sort((a, b) => {
          const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          return am - bm;
        });
        setComments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `posts/${post.id}/comments`)
    );
    return unsub;
  }, [commentsOpen, post.id]);

  const likeBusyRef = useRef(false);
  const saveBusyRef = useRef(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  const toggleLike = async () => {
    if (!myUid || likeBusyRef.current) return;
    likeBusyRef.current = true;
    const likeRef = doc(db, 'posts', post.id, 'likes', myUid);
    const postRef = doc(db, 'posts', post.id);
    const prevLiked = liked;
    try {
      if (prevLiked) {
        likedStatusCache.set(likeCacheKey, false);
        setLiked(false);
        await deleteDoc(likeRef);
        if (post.likesCount > 0) {
          await updateDoc(postRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
        }
      } else {
        likedStatusCache.set(likeCacheKey, true);
        setLiked(true);
        const existingLike = await getDoc(likeRef);
        if (!existingLike.exists()) {
          await setDoc(likeRef, { uid: myUid, createdAt: serverTimestamp() });
          await updateDoc(postRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
          if (!isOwner) {
            await createNotification(
              post.authorUid,
              'like',
              `${myProfile?.displayName || 'Someone'} liked your post`,
              post.caption.slice(0, 100),
              post.id
            );
          }
        }
      }
    } catch (err) {
      likedStatusCache.set(likeCacheKey, prevLiked);
      setLiked(prevLiked);
      handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}/likes/${myUid}`);
    } finally {
      likeBusyRef.current = false;
    }
  };

  const toggleBookmark = async (targetCollection = 'Saved') => {
    if (!myUid || saveBusyRef.current) return;
    saveBusyRef.current = true;
    const bmRef = doc(db, 'bookmarks', bookmarkId);
    const postRef = doc(db, 'posts', post.id);
    const cleanCollection = targetCollection.trim().slice(0, 60) || 'Saved';
    try {
      if (isSaved && cleanCollection === (currentBookmark?.collectionName || 'Saved') && !folderModalOpen) {
        await deleteDoc(bmRef);
        if (post.savesCount > 0) {
          await updateDoc(postRef, { savesCount: increment(-1), updatedAt: serverTimestamp() });
        }
        showToast('Removed from saved posts.', 'info');
      } else {
        const existingBm = await getDoc(bmRef);
        if (!existingBm.exists()) {
          await setDoc(bmRef, {
            uid: myUid,
            postId: post.id,
            collectionName: cleanCollection,
            createdAt: serverTimestamp(),
          });
          await updateDoc(postRef, { savesCount: increment(1), updatedAt: serverTimestamp() });
          showToast(`Saved to "${cleanCollection}".`, 'success');
        } else {
          await updateDoc(bmRef, { collectionName: cleanCollection });
          showToast(`Moved bookmark to "${cleanCollection}".`, 'success');
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `bookmarks/${bookmarkId}`);
    } finally {
      saveBusyRef.current = false;
    }
  };

  const openSaveFolderPicker = async () => {
    setFolderModalOpen(true);
    if (!myUid) return;
    setLoadingFolders(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'userVault', myUid, 'items'), where('kind', '==', 'saved_collection'), limit(30))
      );
      const customNames = snap.docs
        .map((d) => safeParseVaultJson<SavedCollectionPayload | null>((d.data() as { payloadJson?: string }).payloadJson, null)?.name)
        .filter((n): n is string => Boolean(n && n.trim()));
      const existingBookmarkFolders = bookmarks
        .map((b) => b.collectionName)
        .filter((n): n is string => Boolean(n && n.trim()));
      const merged = Array.from(new Set(['Saved', 'Favorites', 'Inspiration', ...customNames, ...existingBookmarkFolders]));
      setSavedFolders(merged);
    } catch {
      // fallback to defaults
    } finally {
      setLoadingFolders(false);
    }
  };

  const handleCreateFolderAndSave = async () => {
    const clean = newFolderName.trim().slice(0, 50);
    if (!clean || !myUid) return;
    try {
      const payload: SavedCollectionPayload = {
        name: clean,
        color: 'purple',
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
      setSavedFolders((prev) => Array.from(new Set([...prev, clean])));
      setNewFolderName('');
      await toggleBookmark(clean);
      setFolderModalOpen(false);
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const handleRepost = async () => {
    if (!myUid) return;
    const cleanTrack = post.musicTrack?.trackId
      ? {
          trackId: String(post.musicTrack.trackId).slice(0, 64),
          title: String(post.musicTrack.title || 'Track').slice(0, 160),
          artist: String(post.musicTrack.artist || 'Artist').slice(0, 160),
          ...(post.musicTrack.artworkUrl ? { artworkUrl: String(post.musicTrack.artworkUrl).slice(0, 500) } : {}),
          ...(post.musicTrack.previewUrl ? { previewUrl: String(post.musicTrack.previewUrl).slice(0, 500) } : {}),
          ...(post.musicTrack.region ? { region: String(post.musicTrack.region).slice(0, 40) } : {}),
        }
      : null;
    try {
      await addDoc(collection(db, 'posts'), {
        authorUid: myUid,
        kind: post.kind,
        caption: post.caption,
        mediaUrls: post.mediaUrls || [],
        filter: post.filter || 'none',
        location: post.location || '',
        hashtags: post.hashtags || [],
        mentions: post.mentions || [],
        musicTrack: cleanTrack,
        privacy: 'public',
        isDraft: false,
        repostOfId: post.id,
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        savesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'posts', post.id), {
        repostsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      if (!isOwner) {
        await createNotification(
          post.authorUid,
          'repost',
          `${myProfile?.displayName || 'Someone'} reposted your post`,
          post.caption.slice(0, 80),
          post.id
        );
      }
      showToast('Reposted to your feed.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posts');
    }
  };

  const handleAddComment = async () => {
    if (!myUid) return;
    const text = commentText.trim().slice(0, 1000);
    if (!text) return;
    try {
      await addDoc(collection(db, 'posts', post.id, 'comments'), {
        authorUid: myUid,
        text,
        ...(replyTo ? { parentCommentId: replyTo.id } : {}),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'posts', post.id), {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      if (!isOwner) {
        await createNotification(
          post.authorUid,
          'comment',
          `${myProfile?.displayName || 'Someone'} commented on your post`,
          text.slice(0, 100),
          post.id
        );
      }
      setCommentText('');
      setReplyTo(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `posts/${post.id}/comments`);
    }
  };

  const handleSaveEdit = async () => {
    const trimmed = editCaption.trim().slice(0, 2200);
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        caption: trimmed,
        updatedAt: serverTimestamp(),
      });
      setEditing(false);
      showToast('Post updated.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${post.id}`);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteDoc(doc(db, 'posts', post.id));
      showToast('Post deleted.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${post.id}`);
    }
  };

  const handleHide = async () => {
    if (!myUid) return;
    try {
      await updateDoc(doc(db, 'users', myUid), {
        hiddenPostIds: arrayUnion(post.id),
        updatedAt: serverTimestamp(),
      });
      setMenuOpen(false);
      showToast('Post hidden from your feed.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${myUid}`);
    }
  };

  const handleReport = async () => {
    if (!myUid || reportReason.trim().length < 3) return;
    try {
      await addDoc(collection(db, 'reports'), {
        reporterUid: myUid,
        targetType: post.kind === 'reel' ? 'reel' : 'post',
        targetId: post.id,
        category: reportCategory,
        reason: reportReason.trim().slice(0, 400),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setReportOpen(false);
      setReportReason('');
      setReportCategory('spam');
      showToast('Report submitted for moderation review.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reports');
    }
  };

  const handleTranslate = async () => {
    if (translated) {
      setTranslated(null);
      return;
    }
    if (!post.caption.trim()) return;
    setTranslating(true);
    try {
      const res = await callNexoraChatGpt({
        mode: 'translate',
        prompt: post.caption,
        language: 'English',
      });
      setTranslated(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Translation unavailable.', 'error');
    } finally {
      setTranslating(false);
    }
  };

  const validMedia = (post.mediaUrls || []).filter((u) => isSafeUrl(u));
  const currentMedia = validMedia[mediaIdx];
  const isVideoUrl = (u: string) => /\.(mp4|webm|mov)(\?|$)/i.test(u);
  const filterClass = post.filter ? `filter-${post.filter}` : 'filter-none';

  return (
    <article className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
        <div
          onClick={() => onOpenProfile(post.authorUid)}
          className="flex items-center gap-3 min-w-0 cursor-pointer"
        >
          <Avatar
            src={author?.photoURL}
            name={author?.displayName || 'NEXORA Member'}
            size="md"
            showStatus
            isOnline={onlineUids.has(post.authorUid)}
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-950 dark:text-white flex items-center gap-1 truncate">
              <span className="truncate">{author?.displayName || 'NEXORA Member'}</span>
              {author?.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 truncate">
              <span>@{author?.username || 'member'}</span>
              <span aria-hidden="true">·</span>
              <span>{formatRelativeTime(post.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{post.privacy}</span>
              {post.isDraft && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-orange-500 font-medium">Draft</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div ref={menuContainerRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Post options"
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500 cursor-pointer touch-manipulation"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
          {menuOpen && (
            <div
              className="absolute right-0 mt-1 w-48 rounded-2xl bg-white dark:bg-[#191D2D] border border-zinc-200 dark:border-zinc-700 shadow-xl py-1.5 z-20 text-xs font-medium"
            >
              {isOwner && (
                <>
                  <button
                    onClick={() => {
                      setEditing(true);
                      setEditCaption(post.caption);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit post
                  </button>
                  {post.isDraft && (
                    <button
                      onClick={async () => {
                        try {
                          await updateDoc(doc(db, 'posts', post.id), { isDraft: false, updatedAt: serverTimestamp() });
                          setMenuOpen(false);
                          showToast('Draft published!', 'success');
                        } catch (err) {
                          showToast(formatFirestoreError(err).message, 'error');
                          handleFirestoreError(err, OperationType.UPDATE, `posts/${post.id}`);
                        }
                      }}
                      className="w-full px-3.5 py-2 text-left text-purple-600 dark:text-purple-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      Publish draft now
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      handleDelete();
                    }}
                    className="w-full px-3.5 py-2 text-left text-red-600 hover:bg-red-500/10 flex items-center gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete post
                  </button>
                </>
              )}
              <button
                onClick={() => {
                  setMenuOpen(false);
                  void openSaveFolderPicker();
                }}
                className="w-full px-3.5 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
              >
                <Folder className="w-3.5 h-3.5 text-purple-600" />
                <span>{isSaved ? 'Move to folder...' : 'Save to folder...'}</span>
              </button>
              {post.caption && (
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    handleTranslate();
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                >
                  <Languages className="w-3.5 h-3.5" /> {translated ? 'Show original' : 'Translate with ChatGPT'}
                </button>
              )}
              {!isOwner && (
                <>
                  <button
                    onClick={handleHide}
                    className="w-full px-3.5 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                  >
                    <EyeOff className="w-3.5 h-3.5" /> Hide post
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      setReportOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-red-600 hover:bg-red-500/10 flex items-center gap-2"
                  >
                    <Flag className="w-3.5 h-3.5" /> Report post
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Caption & Metadata */}
      {(post.caption || editing || post.location || post.repostOfId) && (
        <div className="px-4 sm:px-5 pb-3 space-y-2">
          {post.repostOfId && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1">
              <Repeat2 className="w-3.5 h-3.5" /> Reposted
            </p>
          )}
          {editing ? (
            <div className="space-y-2">
              <textarea
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                rows={3}
                className="w-full p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setEditing(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  className="px-3.5 py-1.5 rounded-lg nexora-gradient text-white text-xs font-semibold"
                >
                  Save
                </button>
              </div>
            </div>
          ) : (
            post.caption && (
              <p className="text-[15px] text-zinc-900 dark:text-zinc-100 leading-relaxed whitespace-pre-wrap break-words">
                {translated || post.caption}
              </p>
            )
          )}
          {translating && <p className="text-xs text-blue-500">Translating with ChatGPT...</p>}
          {post.hashtags && post.hashtags.length > 0 && (
            <p className="text-xs text-purple-600 dark:text-purple-400 flex flex-wrap gap-x-2 gap-y-0.5">
              {post.hashtags.map((tag) => (
                <span key={tag}>{tag.startsWith('#') ? tag : `#${tag}`}</span>
              ))}
            </p>
          )}
          {post.location && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              <span>{post.location}</span>
            </p>
          )}
        </div>
      )}

      {/* Music strip if attached */}
      {post.musicTrack && (
        <div className="mx-4 sm:mx-5 mb-3 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Music2 className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
            <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
              {post.musicTrack.title} · {post.musicTrack.artist}
            </span>
          </div>
          <button
            onClick={() => playTrackPreview(post.musicTrack!)}
            className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center shrink-0"
            aria-label="Play song preview"
          >
            {playingTrack?.trackId === post.musicTrack.trackId && isTrackPlaying ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 ml-0.5" />
            )}
          </button>
        </div>
      )}

      {/* Media Carousel */}
      {currentMedia && (
        <div className="relative bg-black">
          {isVideoUrl(currentMedia) || post.kind === 'video' || post.kind === 'reel' ? (
            <video
              src={currentMedia}
              controls
              playsInline
              preload="metadata"
              className={`w-full max-h-[540px] object-contain mx-auto ${filterClass}`}
            />
          ) : (
            <img
              src={currentMedia}
              alt={post.caption || 'Post media'}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onClick={() => setLightboxUrl(currentMedia)}
              className={`w-full max-h-[540px] object-cover cursor-zoom-in ${filterClass}`}
            />
          )}
          {validMedia.length > 1 && (
            <>
              {mediaIdx > 0 && (
                <button
                  onClick={() => setMediaIdx((i) => i - 1)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
                  aria-label="Previous media"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              {mediaIdx < validMedia.length - 1 && (
                <button
                  onClick={() => setMediaIdx((i) => i + 1)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
                  aria-label="Next media"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
              <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-black/65 text-white text-[11px] font-mono tabular-nums">
                {mediaIdx + 1} / {validMedia.length}
              </span>
            </>
          )}
        </div>
      )}

      {/* Action Bar */}
      <div className="px-2 sm:px-4 py-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-1 min-w-0">
        <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
          <button
            type="button"
            onClick={toggleLike}
            className={`min-h-[42px] px-2 sm:px-3 rounded-xl inline-flex items-center gap-1 sm:gap-1.5 text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
              liked
                ? 'text-pink-500 bg-pink-500/10'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Heart className={`w-4 h-4 shrink-0 ${liked ? 'fill-pink-500' : ''}`} />
            <span className="tabular-nums">{post.likesCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setCommentsOpen((o) => !o)}
            className="min-h-[42px] px-2 sm:px-3 rounded-xl inline-flex items-center gap-1 sm:gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer touch-manipulation"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">{post.commentsCount}</span>
          </button>

          <button
            type="button"
            onClick={handleRepost}
            className="min-h-[42px] px-2 sm:px-3 rounded-xl inline-flex items-center gap-1 sm:gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer touch-manipulation"
          >
            <Repeat2 className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">{post.repostsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onShareToMessage) {
                onShareToMessage(post);
              } else {
                navigator.clipboard?.writeText(window.location.href).catch(() => {});
                showToast('Post link copied.', 'success');
              }
            }}
            className="min-h-[42px] px-2 sm:px-3 rounded-xl inline-flex items-center gap-1 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer touch-manipulation"
            aria-label="Share post"
          >
            <Share2 className="w-4 h-4 shrink-0" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => void toggleBookmark(currentBookmark?.collectionName || 'Saved')}
          aria-label="Save post"
          title={isSaved ? `Saved in ${currentBookmark?.collectionName || 'Saved'}` : 'Save post'}
          className={`min-h-[42px] min-w-[42px] shrink-0 rounded-xl flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
            isSaved
              ? 'text-purple-600 dark:text-purple-400 bg-purple-600/10'
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
          }`}
        >
          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Comments Section */}
      {commentsOpen && (
        <div className="px-4 sm:px-5 py-3.5 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0F121D] space-y-3">
          {comments.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-2">No comments yet. Be the first to comment.</p>
          ) : (
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {comments.map((c) => {
                const ca = profilesMap[c.authorUid];
                return (
                  <div
                    key={c.id}
                    className={`flex items-start gap-2.5 ${c.parentCommentId ? 'ml-7' : ''}`}
                  >
                    <Avatar src={ca?.photoURL} name={ca?.displayName} size="xs" onClick={() => onOpenProfile(c.authorUid)} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs">
                        <span className="font-semibold text-zinc-900 dark:text-white">{ca?.displayName || 'Member'}</span>{' '}
                        <span className="text-zinc-400">{formatRelativeTime(c.createdAt)}</span>
                      </p>
                      <p className="text-sm text-zinc-800 dark:text-zinc-200 mt-0.5 break-words">{c.text}</p>
                      <button
                        onClick={() => setReplyTo(c)}
                        className="text-[11px] text-zinc-500 hover:text-purple-600 dark:hover:text-purple-400 mt-0.5 font-medium"
                      >
                        Reply
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {replyTo && (
            <div className="flex items-center justify-between text-xs text-purple-600 dark:text-purple-400 bg-purple-600/10 px-3 py-1.5 rounded-lg">
              <span className="truncate">Replying to {profilesMap[replyTo.authorUid]?.displayName || 'comment'}</span>
              <button onClick={() => setReplyTo(null)}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAddComment();
            }}
            className="flex items-center gap-2 min-w-0 w-full"
          >
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={replyTo ? 'Write a reply...' : 'Add a comment...'}
              className="flex-1 min-w-0 w-full px-3 sm:px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <button
              type="submit"
              aria-label="Send comment"
              className="shrink-0 min-h-[42px] min-w-[42px] rounded-xl nexora-gradient text-white flex items-center justify-center cursor-pointer touch-manipulation"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Fullscreen Image Lightbox with Save */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
        >
          <div className="absolute top-4 right-4 flex items-center gap-2">
            <a
              href={lightboxUrl}
              download
              onClick={(e) => e.stopPropagation()}
              className="min-h-[42px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" /> Save
            </a>
            <button
              onClick={() => setLightboxUrl(null)}
              className="min-h-[42px] min-w-[42px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
              aria-label="Close fullscreen image"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <img
            src={lightboxUrl}
            alt="Full screen view"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[90vh] object-contain rounded-xl"
          />
        </div>
      )}

      {/* Save to Folder Modal */}
      {folderModalOpen && (
        <div
          onClick={() => setFolderModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <Folder className="w-4 h-4 text-purple-600" /> Save to Collection Folder
              </h3>
              <button onClick={() => setFolderModalOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            {loadingFolders ? (
              <p className="text-xs text-zinc-500 py-4 text-center">Loading folders...</p>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {savedFolders.map((fname) => {
                  const active = isSaved && (currentBookmark?.collectionName || 'Saved') === fname;
                  return (
                    <button
                      key={fname}
                      type="button"
                      onClick={async () => {
                        await toggleBookmark(fname);
                        setFolderModalOpen(false);
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between ${
                        active
                          ? 'bg-purple-600/15 text-purple-700 dark:text-purple-300 border border-purple-500/40'
                          : 'bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Folder className="w-3.5 h-3.5 shrink-0" /> {fname}
                      </span>
                      {active && <span className="text-[10px] font-bold">Current</span>}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                maxLength={50}
                placeholder="New folder name..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none"
              />
              <button
                type="button"
                disabled={!newFolderName.trim()}
                onClick={() => void handleCreateFolderAndSave()}
                className="px-3 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 shrink-0"
              >
                <FolderPlus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6">
            <h3 className="font-display font-bold text-lg mb-2">Report Post</h3>
            <p className="text-xs text-zinc-500 mb-3">
              Select a category and explain why this content violates NEXORA community guidelines.
            </p>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'spam', label: 'Spam' },
                  { id: 'harassment', label: 'Harassment' },
                  { id: 'hate_speech', label: 'Hate Speech' },
                  { id: 'violence', label: 'Violence' },
                  { id: 'scam', label: 'Scam / Fraud' },
                  { id: 'misinformation', label: 'Misinformation' },
                  { id: 'other', label: 'Other' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setReportCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                    reportCategory === cat.id
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            <textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              rows={3}
              placeholder="Provide details for the moderation team..."
              className="w-full p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setReportOpen(false)} className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500">
                Cancel
              </button>
              <button
                onClick={handleReport}
                disabled={reportReason.trim().length < 3}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-500 disabled:opacity-50"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
});
