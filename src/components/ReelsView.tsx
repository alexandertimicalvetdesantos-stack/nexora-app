import { useEffect, useRef, useState } from 'react';
import {
  Film,
  Plus,
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Music2,
  X,
  Send,
  Loader2,
  Trash2,
  ChevronUp,
  ChevronDown,
  Upload,
} from 'lucide-react';
import {
  collection,
  addDoc,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
  increment,
} from 'firebase/firestore';
import { db, formatFirestoreError, formatRelativeTime, handleFirestoreError, isSafeUrl, OperationType } from '../lib/firebase';
import { uploadMediaFiles } from '../lib/api';
import { useNexora } from '../context/NexoraContext';
import { Avatar, VerifiedBadge } from './Avatar';
import { MusicLibrary } from './MusicLibraryModal';
import type { CommentDoc, MusicTrack, PostDoc } from '../types';

const SPEEDS = [0.5, 1, 1.5, 2];
const FILTERS = ['none', 'warm', 'cool', 'vivid', 'fade', 'mono'];

export function ReelsView({ onOpenProfile }: { onOpenProfile: (uid: string) => void }) {
  const { user, profilesMap, onlineUids, bookmarks, playTrackPreview, showToast } = useNexora();
  const myUid = user?.uid || '';

  const [reels, setReels] = useState<PostDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Comments drawer
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<CommentDoc[]>([]);
  const [commentText, setCommentText] = useState('');

  // Upload Reel modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [reelVideoUrl, setReelVideoUrl] = useState('');
  const [reelCaption, setReelCaption] = useState('');
  const [reelFilter, setReelFilter] = useState('none');
  const [reelPrivacy, setReelPrivacy] = useState<'public' | 'friends'>('public');
  const [reelMusic, setReelMusic] = useState<MusicTrack | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (!myUid) return;
    const loadTimeout = window.setTimeout(() => {
      setLoading(false);
    }, 8000);
    const q = query(
      collection(db, 'posts'),
      where('kind', '==', 'reel'),
      where('isDraft', '==', false),
      where('privacy', 'in', ['public', 'friends']),
      limit(25)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        window.clearTimeout(loadTimeout);
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PostDoc, 'id'>) }))
          .filter((r) => !r.isDraft);
        list.sort((a, b) => {
          const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          return bm - am;
        });
        setReels(list);
        setLoading(false);
      },
      (err) => {
        window.clearTimeout(loadTimeout);
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'posts');
      }
    );
    return () => {
      window.clearTimeout(loadTimeout);
      unsub();
    };
  }, [myUid]);

  const currentReel = reels[activeIdx] || null;

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed, activeIdx]);

  useEffect(() => {
    if (!commentsOpen || !currentReel) return;
    const unsub = onSnapshot(
      query(collection(db, 'posts', currentReel.id, 'comments'), limit(60)),
      (snap) => {
        setComments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentDoc, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `posts/${currentReel.id}/comments`)
    );
    return unsub;
  }, [commentsOpen, currentReel]);

  const handleTogglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  };

  const handleLike = async (reel: PostDoc) => {
    if (!myUid) return;
    const likeRef = doc(db, 'posts', reel.id, 'likes', myUid);
    const postRef = doc(db, 'posts', reel.id);
    try {
      const existing = await getDoc(likeRef);
      if (existing.exists()) {
        await deleteDoc(likeRef);
        if (reel.likesCount > 0) {
          await updateDoc(postRef, {
            likesCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
        }
        showToast('Removed like.', 'info');
      } else {
        await setDoc(likeRef, {
          uid: myUid,
          createdAt: serverTimestamp(),
        });
        await updateDoc(postRef, {
          likesCount: increment(1),
          updatedAt: serverTimestamp(),
        });
        showToast('Liked reel.', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `posts/${reel.id}/likes/${myUid}`);
    }
  };

  const handleSave = async (reel: PostDoc) => {
    if (!myUid) return;
    const id = `${myUid}__${reel.id}`;
    const bmRef = doc(db, 'bookmarks', id);
    const exists = bookmarks.some((b) => b.id === id);
    try {
      if (exists) {
        await deleteDoc(bmRef);
        if (reel.savesCount > 0) {
          await updateDoc(doc(db, 'posts', reel.id), {
            savesCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
        }
        showToast('Removed from saved.', 'info');
      } else {
        const existingBm = await getDoc(bmRef);
        if (!existingBm.exists()) {
          await setDoc(bmRef, {
            uid: myUid,
            postId: reel.id,
            collectionName: 'Reels',
            createdAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'posts', reel.id), {
            savesCount: increment(1),
            updatedAt: serverTimestamp(),
          });
        }
        showToast('Reel saved.', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `bookmarks/${id}`);
    }
  };

  const handlePublishReel = async () => {
    if (!myUid || !reelVideoUrl) {
      showToast('Please upload a vertical video first.', 'info');
      return;
    }
    setPublishing(true);
    const trimmed = reelCaption.trim().slice(0, 2200);
    const hashtags = Array.from(new Set(trimmed.match(/#[a-zA-Z0-9_]+/g) || [])).slice(0, 15);
    try {
      await addDoc(collection(db, 'posts'), {
        authorUid: myUid,
        kind: 'reel',
        caption: trimmed,
        mediaUrls: [reelVideoUrl],
        filter: reelFilter,
        hashtags,
        mentions: [],
        musicTrack: reelMusic
          ? {
              trackId: reelMusic.trackId,
              title: reelMusic.title.slice(0, 160),
              artist: reelMusic.artist.slice(0, 160),
              artworkUrl: (reelMusic.artworkUrl || '').slice(0, 500),
              previewUrl: (reelMusic.previewUrl || '').slice(0, 500),
              region: (reelMusic.region || 'global').slice(0, 40),
            }
          : null,
        privacy: reelPrivacy,
        isDraft: false,
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        savesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setReelVideoUrl('');
      setReelCaption('');
      setReelMusic(null);
      setReelFilter('none');
      setUploadOpen(false);
      setActiveIdx(0);
      showToast('Reel published!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posts');
    } finally {
      setPublishing(false);
    }
  };

  const handleAddComment = async () => {
    if (!myUid || !currentReel || !commentText.trim()) return;
    try {
      await addDoc(collection(db, 'posts', currentReel.id, 'comments'), {
        authorUid: myUid,
        text: commentText.trim().slice(0, 1000),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'posts', currentReel.id), {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      setCommentText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `posts/${currentReel.id}/comments`);
    }
  };

  return (
    <div className="max-w-4xl mx-auto w-full flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-zinc-950 dark:text-white">Reels</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Full-screen vertical short videos · Speed, filters & licensed music
          </p>
        </div>
        <button
          onClick={() => setUploadOpen(true)}
          className="px-4 py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95"
        >
          <Plus className="w-4 h-4" /> Upload Reel
        </button>
      </div>

      {loading ? (
        <div className="py-24">
          <Loader2 className="w-7 h-7 animate-spin text-purple-600" />
        </div>
      ) : !currentReel ? (
        <div className="w-full max-w-md rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 py-20 px-8 text-center">
          <Film className="w-11 h-11 mx-auto text-zinc-400 mb-3" />
          <h2 className="font-display font-bold text-xl text-zinc-900 dark:text-white">No Reels uploaded yet</h2>
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Upload a real short video (MP4/WebM), pick a filter, adjust playback speed, and attach a track from the Music Library.
          </p>
          <button
            onClick={() => setUploadOpen(true)}
            className="mt-6 px-5 py-2.5 rounded-xl nexora-gradient text-white text-sm font-semibold"
          >
            Upload First Reel
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-4 w-full">
          {/* Vertical 9:16 Video Frame */}
          <div className="relative w-full max-w-[390px] aspect-[9/16] max-h-[76vh] rounded-3xl overflow-hidden bg-black shadow-2xl border border-zinc-800">
            {currentReel.mediaUrls[0] && isSafeUrl(currentReel.mediaUrls[0]) && (
              <video
                ref={videoRef}
                key={currentReel.id}
                src={currentReel.mediaUrls[0]}
                autoPlay
                loop
                muted={muted}
                playsInline
                onClick={handleTogglePlay}
                className={`w-full h-full object-cover cursor-pointer filter-${currentReel.filter || 'none'}`}
              />
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/35 pointer-events-none" />

            {/* Top controls */}
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-white">
              <button
                onClick={() => {
                  const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
                  setSpeed(next);
                }}
                className="px-2.5 py-1 rounded-lg bg-black/50 backdrop-blur text-xs font-mono font-semibold"
              >
                {speed}x
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setMuted((m) => !m)}
                  className="w-9 h-9 rounded-full bg-black/50 backdrop-blur flex items-center justify-center"
                  aria-label="Toggle mute"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                {currentReel.authorUid === myUid && (
                  <button
                    onClick={async () => {
                      try {
                        await deleteDoc(doc(db, 'posts', currentReel.id));
                        setActiveIdx(0);
                        showToast('Reel deleted.', 'info');
                      } catch (err) {
                        showToast(formatFirestoreError(err).message, 'error');
                        handleFirestoreError(err, OperationType.DELETE, `posts/${currentReel.id}`);
                      }
                    }}
                    className="w-9 h-9 rounded-full bg-black/50 backdrop-blur flex items-center justify-center text-red-400"
                    aria-label="Delete reel"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Pause indicator */}
            {paused && (
              <button
                onClick={handleTogglePlay}
                className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-black/60 text-white flex items-center justify-center"
              >
                <Play className="w-7 h-7 fill-white ml-1" />
              </button>
            )}

            {/* Right Action Stack */}
            <div className="absolute right-3 bottom-24 flex flex-col items-center gap-4 text-white">
              <button onClick={() => handleLike(currentReel)} className="flex flex-col items-center gap-1">
                <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur flex items-center justify-center hover:bg-pink-500/80 transition-colors">
                  <Heart className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-mono tabular-nums">{currentReel.likesCount}</span>
              </button>
              <button onClick={() => setCommentsOpen(true)} className="flex flex-col items-center gap-1">
                <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur flex items-center justify-center">
                  <MessageCircle className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-mono tabular-nums">{currentReel.commentsCount}</span>
              </button>
              <button onClick={() => handleSave(currentReel)} className="flex flex-col items-center gap-1">
                <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur flex items-center justify-center">
                  <Bookmark
                    className={`w-5 h-5 ${
                      bookmarks.some((b) => b.id === `${myUid}__${currentReel.id}`) ? 'fill-purple-400 text-purple-400' : ''
                    }`}
                  />
                </span>
                <span className="text-[11px] font-mono tabular-nums">{currentReel.savesCount}</span>
              </button>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(window.location.href).catch(() => {});
                  showToast('Reel link copied.', 'success');
                }}
                className="w-11 h-11 rounded-full bg-black/45 backdrop-blur flex items-center justify-center"
              >
                <Share2 className="w-5 h-5" />
              </button>
              <button
                onClick={handleTogglePlay}
                className="w-11 h-11 rounded-full bg-black/45 backdrop-blur flex items-center justify-center"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
            </div>

            {/* Bottom Author & Caption */}
            <div className="absolute left-4 right-16 bottom-5 text-white space-y-2">
              <div
                onClick={() => onOpenProfile(currentReel.authorUid)}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <Avatar
                  src={profilesMap[currentReel.authorUid]?.photoURL}
                  name={profilesMap[currentReel.authorUid]?.displayName}
                  size="sm"
                  showStatus
                  isOnline={onlineUids.has(currentReel.authorUid)}
                />
                <span className="text-sm font-semibold flex items-center gap-1">
                  {profilesMap[currentReel.authorUid]?.displayName || 'Creator'}
                  {profilesMap[currentReel.authorUid]?.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                </span>
              </div>
              {currentReel.caption && (
                <p className="text-xs text-white/90 line-clamp-3 leading-relaxed">{currentReel.caption}</p>
              )}
              {currentReel.musicTrack && (
                <button
                  onClick={() => playTrackPreview(currentReel.musicTrack!)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/50 backdrop-blur text-[11px] text-white/95 max-w-full truncate"
                >
                  <Music2 className="w-3 h-3 shrink-0 text-pink-400" />
                  <span className="truncate">
                    {currentReel.musicTrack.title} · {currentReel.musicTrack.artist}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Next / Prev vertical navigation */}
          {reels.length > 1 && (
            <div className="hidden sm:flex flex-col gap-2">
              <button
                disabled={activeIdx === 0}
                onClick={() => {
                  setActiveIdx((i) => Math.max(0, i - 1));
                  setPaused(false);
                }}
                className="w-11 h-11 rounded-full bg-zinc-100 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center disabled:opacity-40"
                aria-label="Previous reel"
              >
                <ChevronUp className="w-5 h-5" />
              </button>
              <span className="text-[11px] font-mono text-center text-zinc-500 tabular-nums">
                {activeIdx + 1}/{reels.length}
              </span>
              <button
                disabled={activeIdx >= reels.length - 1}
                onClick={() => {
                  setActiveIdx((i) => Math.min(reels.length - 1, i + 1));
                  setPaused(false);
                }}
                className="w-11 h-11 rounded-full bg-zinc-100 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center disabled:opacity-40"
                aria-label="Next reel"
              >
                <ChevronDown className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Reel Comments Modal */}
      {commentsOpen && currentReel && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col max-h-[75vh]">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="font-display font-bold text-base">Comments ({comments.length})</h3>
              <button onClick={() => setCommentsOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3 space-y-3">
              {comments.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">No comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5">
                    <Avatar src={profilesMap[c.authorUid]?.photoURL} name={profilesMap[c.authorUid]?.displayName} size="xs" />
                    <div>
                      <p className="text-xs">
                        <span className="font-semibold">{profilesMap[c.authorUid]?.displayName || 'Member'}</span>{' '}
                        <span className="text-zinc-400">{formatRelativeTime(c.createdAt)}</span>
                      </p>
                      <p className="text-sm text-zinc-700 dark:text-zinc-300">{c.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddComment();
              }}
              className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex gap-2"
            >
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none"
              />
              <button type="submit" className="w-10 h-10 rounded-xl nexora-gradient text-white flex items-center justify-center">
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Upload Reel Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg">Upload Reel</h3>
              <button onClick={() => setUploadOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {reelVideoUrl ? (
              <div className="relative aspect-[9/16] max-h-64 mx-auto rounded-2xl overflow-hidden bg-black mb-3">
                <video src={reelVideoUrl} controls className={`w-full h-full object-cover filter-${reelFilter}`} />
              </div>
            ) : (
              <label className="cursor-pointer block rounded-2xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 py-12 text-center hover:border-purple-500 transition-colors mb-3">
                {uploading ? (
                  <Loader2 className="w-7 h-7 animate-spin mx-auto text-purple-600" />
                ) : (
                  <Upload className="w-7 h-7 mx-auto text-zinc-400 mb-2" />
                )}
                <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  {uploading ? 'Uploading video...' : 'Choose MP4 / WebM video (max 25MB)'}
                </p>
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setUploading(true);
                    try {
                      const [res] = await uploadMediaFiles([f]);
                      setReelVideoUrl(res.url);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
                    } finally {
                      setUploading(false);
                    }
                  }}
                />
              </label>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-3">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  onClick={() => setReelFilter(f)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize shrink-0 ${
                    reelFilter === f ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <textarea
              value={reelCaption}
              onChange={(e) => setReelCaption(e.target.value)}
              rows={3}
              placeholder="Write a caption and #hashtags..."
              className="w-full p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm mb-3 focus:outline-none"
            />

            <div className="flex items-center gap-2 mb-4">
              <button
                onClick={() => setMusicOpen(true)}
                className="flex-1 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium flex items-center gap-1.5 truncate"
              >
                <Music2 className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span className="truncate">{reelMusic ? reelMusic.title : 'Add Music'}</span>
              </button>
              <select
                value={reelPrivacy}
                onChange={(e) => setReelPrivacy(e.target.value as 'public' | 'friends')}
                className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
              >
                <option value="public">Public</option>
                <option value="friends">Friends</option>
              </select>
            </div>

            <button
              disabled={publishing || uploading || !reelVideoUrl}
              onClick={handlePublishReel}
              className="w-full py-2.5 rounded-xl nexora-gradient text-white text-sm font-semibold disabled:opacity-50"
            >
              {publishing ? 'Publishing...' : 'Publish Reel'}
            </button>
          </div>
        </div>
      )}

      {musicOpen && (
        <MusicLibrary
          selectedTrackId={reelMusic?.trackId}
          onSelect={(t) => setReelMusic(t)}
          onClose={() => setMusicOpen(false)}
        />
      )}
    </div>
  );
}
