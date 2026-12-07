import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Eye,
  Heart,
  Send,
  BookmarkCheck,
  Trash2,
  Music2,
  ChevronLeft,
  ChevronRight,
  Share2,
  Repeat,
  Archive,
  Languages,
  Volume2,
  VolumeX,
  Radio,
  BarChart3,
  Pause,
  Play,
  Globe,
  Star,
  Users,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, formatRelativeTime, isSafeUrl } from '../../lib/firebase';
import { useLiveRoom } from '../../lib/liveRoom';
import { useNexora } from '../../context/NexoraContext';
import { Avatar } from '../Avatar';
import {
  STORY_ANIMATIONS,
  STORY_FRAMES,
  TEXT_STYLES,
  getFilterCss,
  parseStoryMeta,
  type StorySticker,
} from '../../lib/storyMedia';
import { StoryDrawOverlay, StoryEffectOverlay } from './StoryEffectOverlay';
import { StoryStickerCard } from './StoryStickerCard';
import type {
  StoryDoc,
  StoryReactionDoc,
  StoryReplyDoc,
  StoryStickerResponseDoc,
} from '../../types';

interface StoryViewerModalProps {
  stories: StoryDoc[];
  initialIndex: number;
  onClose: () => void;
  onOpenProfile: (uid: string) => void;
  onTriggerAddYours?: (prompt: string) => void;
  onRemixStory?: (story: StoryDoc) => void;
}

const QUICK_REACTIONS = ['❤️', '🔥', '😂', '😮', '😢', '👏'];

export function StoryViewerModal({
  stories,
  initialIndex,
  onClose,
  onOpenProfile,
  onTriggerAddYours,
  onRemixStory,
}: StoryViewerModalProps) {
  const { user, myProfile, profilesMap, showToast } = useNexora();
  const myUid = user?.uid || '';

  const [idx, setIdx] = useState(Math.max(0, Math.min(stories.length - 1, initialIndex)));
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [captionLang, setCaptionLang] = useState<string>('original');
  const [activeChapterNote, setActiveChapterNote] = useState<string>('');
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [videoTime, setVideoTime] = useState(0);
  const [floatingCheers, setFloatingCheers] = useState<Array<{ id: string; emoji: string }>>([]);

  // Live Firestore subcollections
  const [viewers, setViewers] = useState<Array<{ uid: string; viewedAt?: unknown }>>([]);
  const [reactions, setReactions] = useState<StoryReactionDoc[]>([]);
  const [replies, setReplies] = useState<StoryReplyDoc[]>([]);
  const [responses, setResponses] = useState<StoryStickerResponseDoc[]>([]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const story = stories[idx] || stories[0];
  const meta = useMemo(() => parseStoryMeta(story?.studioMetaJson), [story?.studioMetaJson]);
  const isOwner = story?.authorUid === myUid;

  // All slides (primary + multi-capture extras)
  const slides = useMemo(() => {
    if (!story) return [];
    const list: string[] = [];
    if (story.mediaUrl && isSafeUrl(story.mediaUrl)) list.push(story.mediaUrl);
    if (meta?.extraMediaUrls) {
      meta.extraMediaUrls.forEach((u) => {
        if (isSafeUrl(u)) list.push(u);
      });
    }
    return list;
  }, [story, meta]);

  // Real-time WebSocket Watch Together / Duo Story Sync
  const syncRoomId = meta?.liveSyncRoomId || '';
  const { memberUids, sendSync } = useLiveRoom(syncRoomId, (pkt) => {
    const emoji = typeof pkt.payload?.emoji === 'string' ? pkt.payload.emoji : '';
    if (emoji) {
      const id = `${Date.now()}_${Math.random()}`;
      setFloatingCheers((prev) => [...prev.slice(-8), { id, emoji }]);
      window.setTimeout(() => {
        setFloatingCheers((prev) => prev.filter((c) => c.id !== id));
      }, 1800);
    }
  });
  const syncMembers = memberUids.length;

  // Record unique view on Firestore (zero fake viewers)
  useEffect(() => {
    if (!story || !myUid || story.authorUid === myUid) return;
    setDoc(doc(db, 'stories', story.id, 'views', myUid), {
      uid: myUid,
      viewedAt: serverTimestamp(),
    })
      .then(() => updateDoc(doc(db, 'stories', story.id), { viewersCount: increment(1) }).catch(() => {}))
      .catch(() => {
        // already viewed
      });
  }, [story?.id, story?.authorUid, myUid]);

  // Subscribe to real Firestore subcollections for active story
  useEffect(() => {
    if (!story?.id) return;
    setSlideIdx(0);
    setProgress(0);
    setCaptionLang('original');
    setActiveChapterNote('');

    const u1 = onSnapshot(query(collection(db, 'stories', story.id, 'responses'), limit(200)), (s) => {
      setResponses(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoryStickerResponseDoc, 'id'>) })));
    }, () => {});
    const u2 = onSnapshot(query(collection(db, 'stories', story.id, 'reactions'), limit(100)), (s) => {
      setReactions(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoryReactionDoc, 'id'>) })));
    }, () => {});
    const u3 = onSnapshot(query(collection(db, 'stories', story.id, 'replies'), limit(100)), (s) => {
      setReplies(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoryReplyDoc, 'id'>) })));
    }, () => {});
    const u4 = isOwner
      ? onSnapshot(query(collection(db, 'stories', story.id, 'views'), limit(150)), (s) => {
          setViewers(s.docs.map((d) => d.data() as { uid: string; viewedAt?: unknown }));
        }, () => {})
      : () => {};

    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [story?.id, isOwner]);

  // Music playback respecting clip start/end & volume
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    if (!story?.musicTrack?.previewUrl || !isSafeUrl(story.musicTrack.previewUrl) || muted) return;
    audio.src = story.musicTrack.previewUrl;
    audio.currentTime = meta?.musicClip?.startSec || 0;
    audio.volume = meta?.musicClip?.volume ?? 0.8;
    if (!paused) {
      void audio.play().catch(() => {});
    }
    return () => {
      audio.pause();
    };
  }, [story?.id, story?.musicTrack?.previewUrl, muted, paused, meta?.musicClip?.startSec, meta?.musicClip?.volume]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const goNext = () => {
    if (slideIdx < slides.length - 1) {
      setSlideIdx((s) => s + 1);
      setProgress(0);
      return;
    }
    if (idx < stories.length - 1) {
      setIdx((i) => i + 1);
      setSlideIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (slideIdx > 0) {
      setSlideIdx((s) => s - 1);
      setProgress(0);
      return;
    }
    if (idx > 0) {
      setIdx((i) => i - 1);
      setSlideIdx(0);
      setProgress(0);
    }
  };

  // Auto-advance timer for photo/text stories (pure state updater; side effects run in effect below)
  useEffect(() => {
    if (!story || paused || insightsOpen || story.kind === 'video') return;
    const durationMs = 7000;
    const stepMs = 80;
    const id = window.setInterval(() => {
      setProgress((p) => (p >= 100 ? 100 : Math.min(100, p + (stepMs / durationMs) * 100)));
    }, stepMs);
    return () => window.clearInterval(id);
  }, [story?.id, story?.kind, paused, insightsOpen, idx, slideIdx, slides.length]);

  useEffect(() => {
    if (!story || paused || insightsOpen || story.kind === 'video') return;
    if (progress >= 100) {
      goNext();
    }
  }, [progress, story?.id, story?.kind, paused, insightsOpen]);

  if (!story) return null;

  const author = profilesMap[story.authorUid];
  const currentMedia = slides[slideIdx] || story.mediaUrl || '';
  const frameClass = STORY_FRAMES.find((f) => f.id === meta?.frameId)?.className || '';
  const animClass = STORY_ANIMATIONS.find((a) => a.id === meta?.animationId)?.className || '';
  const availLangs = Object.keys(meta?.translations || {});
  const displayedCaption =
    captionLang !== 'original' && meta?.translations?.[captionLang]
      ? meta.translations[captionLang]
      : story.text || '';

  const sendReaction = async (emoji: string) => {
    if (!myUid) return;
    try {
      const existing = reactions.find((r) => r.uid === myUid);
      await setDoc(doc(db, 'stories', story.id, 'reactions', myUid), {
        uid: myUid,
        emoji,
        createdAt: serverTimestamp(),
      });
      if (!existing) {
        await updateDoc(doc(db, 'stories', story.id), { reactionsCount: increment(1) }).catch(() => {});
      }
      if (syncRoomId) sendSync({ emoji });
      const cid = `${Date.now()}`;
      setFloatingCheers((prev) => [...prev.slice(-8), { id: cid, emoji }]);
      window.setTimeout(() => setFloatingCheers((p) => p.filter((c) => c.id !== cid)), 1600);
      showToast(`Reacted ${emoji}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reaction failed.', 'error');
    }
  };

  const sendReply = async () => {
    const clean = replyText.trim();
    if (!myUid || !clean || sendingReply) return;
    setSendingReply(true);
    try {
      await addDoc(collection(db, 'stories', story.id, 'replies'), {
        authorUid: myUid,
        text: clean.slice(0, 500),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'stories', story.id), { repliesCount: increment(1) }).catch(() => {});
      if (story.authorUid !== myUid) {
        await addDoc(collection(db, 'notifications'), {
          recipientUid: story.authorUid,
          actorUid: myUid,
          kind: 'story_reply',
          title: `${myProfile?.displayName || 'Friend'} replied to your Story`,
          body: clean.slice(0, 200),
          targetId: story.id,
          isRead: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
      setReplyText('');
      showToast('Reply sent!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send reply.', 'error');
    } finally {
      setSendingReply(false);
    }
  };

  const handleStickerResponse = async (sticker: StorySticker, value: string) => {
    if (!myUid) return;
    try {
      const respId = `${sticker.id}__${myUid}`.slice(0, 120);
      await setDoc(doc(db, 'stories', story.id, 'responses', respId), {
        uid: myUid,
        stickerId: sticker.id,
        stickerKind: sticker.kind,
        value: value.slice(0, 300),
        createdAt: serverTimestamp(),
      });
      showToast('Response saved!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit response.', 'error');
    }
  };

  const handleReshare = async () => {
    if (!story.allowReshare && !isOwner) {
      showToast('Creator disabled resharing on this Story.', 'info');
      return;
    }
    try {
      await addDoc(collection(db, 'stories'), {
        authorUid: myUid,
        kind: story.kind,
        text: `Shared from @${author?.username || 'friend'}${story.text ? ` · ${story.text}` : ''}`.slice(0, 400),
        bgStyle: story.bgStyle || '',
        mediaUrl: story.mediaUrl || '',
        musicTrack: story.musicTrack || null,
        privacy: 'friends',
        isHighlight: false,
        highlightTitle: '',
        viewersCount: 0,
        reactionsCount: 0,
        repliesCount: 0,
        sharesCount: 0,
        allowReshare: true,
        allowRemix: true,
        expiresAtMs: Date.now() + 24 * 60 * 60 * 1000,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'stories', story.id), { sharesCount: increment(1) }).catch(() => {});
      showToast('Reshared to your 24h Story!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reshare failed.', 'error');
    }
  };

  const activeSub =
    meta?.subtitles?.find((s) => (story.kind === 'video' ? videoTime >= s.fromSec && videoTime <= s.toSec : true)) ||
    null;

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-4 select-none">
      <audio
        ref={audioRef}
        onTimeUpdate={() => {
          const a = audioRef.current;
          const end = meta?.musicClip?.endSec || 30;
          const start = meta?.musicClip?.startSec || 0;
          if (a && end > start && a.currentTime >= end) a.currentTime = start;
        }}
      />

      {/* Desktop Prev Button */}
      {idx > 0 && (
        <button
          type="button"
          onClick={goPrev}
          className="hidden sm:flex mr-3 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center"
          aria-label="Previous story"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      {/* 9:16 Viewer Card */}
      <div
        onPointerMove={(e) => {
          if (!meta?.is3DStory) return;
          const r = e.currentTarget.getBoundingClientRect();
          setTilt({
            rx: -((e.clientY - r.top) / r.height - 0.5) * 10,
            ry: ((e.clientX - r.left) / r.width - 0.5) * 10,
          });
        }}
        onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
        className={`relative w-full h-full sm:w-auto sm:h-[92vh] sm:aspect-[9/16] sm:rounded-3xl overflow-hidden flex flex-col justify-between text-white shadow-2xl ${frameClass}`}
        style={{
          background: story.bgStyle || 'linear-gradient(135deg, #7C3AED 0%, #EC4899 55%, #F97316 100%)',
          transform: meta?.is3DStory
            ? `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`
            : undefined,
          transition: 'transform 200ms ease-out',
        }}
      >
        {/* Tap zones left/right */}
        <div
          className="absolute inset-y-20 left-0 w-1/4 z-[8]"
          onClick={goPrev}
        />
        <div
          className="absolute inset-y-20 right-0 w-1/4 z-[8]"
          onClick={goNext}
        />

        {/* Media Layer */}
        {currentMedia && isSafeUrl(currentMedia) && (
          story.kind === 'video' ? (
            <video
              ref={videoRef}
              src={currentMedia}
              autoPlay
              loop={Boolean(meta?.boomerangLoop)}
              muted={muted || Boolean(meta?.videoEdits?.muteOriginal)}
              playsInline
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (meta?.videoEdits?.speed) v.playbackRate = meta.videoEdits.speed;
                if (meta?.videoEdits?.trimStart) v.currentTime = meta.videoEdits.trimStart;
              }}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                setVideoTime(v.currentTime);
                const start = meta?.videoEdits?.trimStart || 0;
                const end = meta?.videoEdits?.trimEnd || v.duration || 15;
                if (end > start) {
                  setProgress(Math.min(100, ((v.currentTime - start) / (end - start)) * 100));
                  if (v.currentTime >= end) {
                    if (meta?.boomerangLoop) v.currentTime = start;
                    else goNext();
                  }
                }
              }}
              className={`absolute inset-0 w-full h-full object-cover ${animClass}`}
              style={{ filter: getFilterCss(meta?.filterId || 'none') }}
            />
          ) : (
            <img
              src={currentMedia}
              alt="Story"
              className={`absolute inset-0 w-full h-full object-cover ${meta?.livingPhoto ? 'story-anim-ken-burns' : animClass}`}
              style={{ filter: getFilterCss(meta?.filterId || 'none') }}
            />
          )
        )}

        <StoryEffectOverlay effectId={meta?.effectId || 'none'} />
        <StoryDrawOverlay strokes={meta?.drawStrokes || []} />

        {/* TOP: Progress Bars + Author Header */}
        <div className="relative z-20 p-3 bg-gradient-to-b from-black/75 via-black/30 to-transparent space-y-2">
          <div className="flex gap-1">
            {stories.map((s, i) => (
              <div key={s.id} className="flex-1 h-0.5 rounded-full bg-white/30 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-75"
                  style={{ width: i < idx ? '100%' : i === idx ? `${progress}%` : '0%' }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile(story.authorUid);
              }}
              className="flex items-center gap-2 min-w-0 text-left"
            >
              <Avatar src={author?.photoURL} name={author?.displayName} size="xs" />
              <div className="min-w-0">
                <p className="text-xs font-display font-bold truncate flex items-center gap-1">
                  <span>{author?.displayName || 'Member'}</span>
                  {story.privacy === 'close_friends' && (
                    <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-zinc-950 text-[8px] font-black inline-flex items-center gap-0.5">
                      <Star className="w-2.5 h-2.5 fill-current" /> Close
                    </span>
                  )}
                  {story.isGlobal && (
                    <span className="px-1.5 py-0.2 rounded-full bg-sky-500 text-white text-[8px] font-black inline-flex items-center gap-0.5">
                      <Globe className="w-2.5 h-2.5" /> Global
                    </span>
                  )}
                </p>
                <p className="text-[10px] text-white/75 truncate">
                  {formatRelativeTime(story.createdAt)}
                  {story.location ? ` · ${story.location}` : ''}
                  {slides.length > 1 ? ` · Slide ${slideIdx + 1}/${slides.length}` : ''}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1">
              {syncRoomId && (
                <span className="px-2 py-1 rounded-full bg-pink-600/85 text-[9px] font-bold inline-flex items-center gap-1">
                  <Radio className="w-3 h-3" /> {syncMembers}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  const next = !paused;
                  setPaused(next);
                  if (next) videoRef.current?.pause();
                  else void videoRef.current?.play().catch(() => {});
                }}
                className="p-1.5 rounded-full hover:bg-white/20"
                title={paused ? 'Resume' : 'Pause'}
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="p-1.5 rounded-full hover:bg-white/20"
                title={muted ? 'Unmute' : 'Mute'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-white/20" aria-label="Close viewer">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Collaborators & Music pill */}
          <div className="flex flex-wrap items-center gap-1.5">
            {story.musicTrack && (
              <span className="text-[10px] bg-black/50 backdrop-blur-xs inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-white/15">
                <Music2 className="w-3 h-3 text-pink-400" />
                {story.musicTrack.title} · {story.musicTrack.artist}
              </span>
            )}
            {(story.collaboratorUids?.length || 0) > 0 && (
              <span className="text-[10px] bg-purple-600/60 inline-flex items-center gap-1 px-2 py-0.5 rounded-full">
                <Users className="w-3 h-3" /> with {story.collaboratorUids!.map((u) => profilesMap[u]?.displayName || 'friend').join(', ')}
              </span>
            )}
            {availLangs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const all = ['original', ...availLangs];
                  const next = all[(all.indexOf(captionLang) + 1) % all.length];
                  setCaptionLang(next);
                }}
                className="text-[10px] bg-black/55 px-2 py-0.5 rounded-full inline-flex items-center gap-1 border border-white/20"
              >
                <Languages className="w-3 h-3 text-sky-300" />
                {captionLang === 'original' ? 'Translate' : captionLang}
              </button>
            )}
          </div>

          {/* Interactive Chapters */}
          {(meta?.chapters?.length || 0) > 0 && (
            <div className="flex gap-1 overflow-x-auto no-scrollbar">
              {meta!.chapters!.map((ch, i) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    if (videoRef.current) videoRef.current.currentTime = ch.atSec;
                    setActiveChapterNote(ch.note || `Chapter ${i + 1}: ${ch.title}`);
                  }}
                  className="shrink-0 px-2 py-0.5 rounded-full bg-white/15 hover:bg-purple-600/70 text-[10px] font-semibold"
                >
                  Ch.{i + 1} {ch.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Rich Text Layers & Interactive Stickers */}
        {meta?.textLayers?.map((tl) => {
          const styleCls = TEXT_STYLES.find((s) => s.id === tl.styleId)?.className || TEXT_STYLES[0].className;
          return (
            <div
              key={tl.id}
              className={`absolute z-10 max-w-[86%] px-3 py-1.5 rounded-xl pointer-events-none ${styleCls}`}
              style={{
                left: `${tl.x}%`,
                top: `${tl.y}%`,
                transform: `translate(-50%, -50%) scale(${tl.scale}) rotate(${tl.rotate}deg)`,
                color: tl.color,
                backgroundColor: tl.bgColor === 'transparent' ? 'transparent' : tl.bgColor,
                textAlign: tl.align,
                fontSize: '1.2rem',
                textShadow: tl.bgColor === 'transparent' ? '0 2px 10px rgba(0,0,0,0.65)' : 'none',
              }}
            >
              {tl.text}
            </div>
          );
        })}

        {meta?.stickers?.map((st) => (
          <div
            key={st.id}
            className="absolute z-15"
            style={{
              left: `${st.x}%`,
              top: `${st.y}%`,
              transform: `translate(-50%, -50%) scale(${st.scale})`,
            }}
          >
            <StoryStickerCard
              sticker={st}
              interactive
              myUid={myUid}
              responses={responses}
              onSubmitResponse={(s, v) => void handleStickerResponse(s, v)}
              onOpenMention={(handle) => {
                const match = Object.values(profilesMap).find(
                  (p) => p.username.toLowerCase() === handle.toLowerCase()
                );
                if (match) {
                  onClose();
                  onOpenProfile(match.uid);
                } else {
                  showToast(`@${handle} not found in loaded profiles.`, 'info');
                }
              }}
              onTriggerAddYours={(prompt) => {
                onClose();
                onTriggerAddYours?.(prompt);
              }}
            />
          </div>
        ))}

        {/* Legacy / plain caption fallback */}
        {(!meta || meta.textLayers.length === 0) && displayedCaption && (
          <div className="relative z-10 text-center px-5 space-y-2 pointer-events-none">
            <p className="font-display font-bold text-xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
              {displayedCaption}
            </p>
            {story.stickerText && (!meta || meta.stickers.length === 0) && (
              <div className="inline-block px-4 py-2 rounded-2xl bg-white text-zinc-950 text-xs font-bold shadow-lg">
                {story.stickerText}
              </div>
            )}
          </div>
        )}

        {/* Active subtitle / chapter note / translated caption */}
        <div className="relative z-15 px-4 space-y-1.5 pointer-events-none mt-auto mb-2 text-center">
          {activeChapterNote && (
            <p className="inline-block px-3 py-1 rounded-xl bg-purple-600/85 text-[11px] font-semibold">
              {activeChapterNote}
            </p>
          )}
          {captionLang !== 'original' && displayedCaption && (
            <p className="inline-block px-3 py-1 rounded-xl bg-black/75 text-xs font-semibold">
              [{captionLang}] {displayedCaption}
            </p>
          )}
          {meta?.musicClip?.showLyricsCard && meta.musicClip.lyricsText && (
            <p className="inline-block px-3 py-1 rounded-xl bg-black/55 text-[11px] italic">
              “{meta.musicClip.lyricsText}”
            </p>
          )}
          {activeSub && (
            <p className="inline-block px-3 py-1 rounded-lg bg-black/80 text-xs font-semibold">
              {activeSub.text}
            </p>
          )}
        </div>

        {/* Floating Live Reaction Cheers */}
        <div className="pointer-events-none absolute right-5 bottom-24 z-30 flex flex-col gap-1">
          {floatingCheers.map((c) => (
            <span key={c.id} className="text-2xl animate-bounce">
              {c.emoji}
            </span>
          ))}
        </div>

        {/* BOTTOM BAR: Quick Reactions + Reply + Share/Remix + Author Analytics */}
        <div className="relative z-20 p-3 pb-safe bg-gradient-to-t from-black/85 via-black/50 to-transparent space-y-2">
          {/* Quick Emoji Reaction Bar */}
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              {QUICK_REACTIONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => void sendReaction(em)}
                  className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/25 hover:scale-110 active:scale-125 transition-all text-base flex items-center justify-center"
                >
                  {em}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              {(story.allowReshare || isOwner) && (
                <button
                  type="button"
                  onClick={() => void handleReshare()}
                  className="p-2 rounded-full bg-white/12 hover:bg-white/25"
                  title="Reshare to your Story"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              )}
              {(story.allowRemix || isOwner) && onRemixStory && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRemixStory(story);
                  }}
                  className="p-2 rounded-full bg-white/12 hover:bg-white/25"
                  title="Remix this Story"
                >
                  <Repeat className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {isOwner ? (
            <div className="flex items-center justify-between gap-2 bg-black/45 backdrop-blur-md rounded-2xl px-3.5 py-2 border border-white/15 text-xs">
              <button
                type="button"
                onClick={() => setInsightsOpen(true)}
                className="inline-flex items-center gap-2 font-semibold hover:text-purple-300"
              >
                <Eye className="w-4 h-4" />
                <span className="tabular-nums">{story.viewersCount}</span>
                <Heart className="w-3.5 h-3.5 text-pink-400 ml-1" />
                <span className="tabular-nums">{story.reactionsCount}</span>
                <BarChart3 className="w-3.5 h-3.5 text-purple-300 ml-1" />
                <span className="text-[11px]">Insights</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await updateDoc(doc(db, 'stories', story.id), {
                      isHighlight: !story.isHighlight,
                      highlightTitle: !story.isHighlight ? 'Highlights' : '',
                    });
                    showToast(story.isHighlight ? 'Removed from Highlights.' : 'Pinned to Highlights!', 'success');
                  }}
                  title="Save as Highlight"
                  className={story.isHighlight ? 'text-amber-400' : 'text-white/80'}
                >
                  <BookmarkCheck className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await updateDoc(doc(db, 'stories', story.id), { isArchived: true });
                    showToast('Moved to Story Archive.', 'info');
                    onClose();
                  }}
                  title="Archive story"
                >
                  <Archive className="w-4 h-4 text-white/80" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteDoc(doc(db, 'stories', story.id));
                    showToast('Story deleted.', 'info');
                    onClose();
                  }}
                  title="Delete story"
                >
                  <Trash2 className="w-4 h-4 text-rose-400" />
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendReply();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value.slice(0, 500))}
                placeholder={`Reply to ${author?.displayName || 'friend'}...`}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-full bg-black/50 backdrop-blur-md border border-white/25 text-xs text-white placeholder:text-white/60 focus:outline-none focus:border-purple-400"
              />
              <button
                type="submit"
                disabled={sendingReply || !replyText.trim()}
                className="w-10 h-10 rounded-full nexora-gradient flex items-center justify-center shrink-0 disabled:opacity-40"
                aria-label="Send reply"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>

        {/* AUTHOR-ONLY REAL VIEWER LIST & ANALYTICS SHEET */}
        {insightsOpen && isOwner && (
          <div
            className="absolute inset-0 z-40 bg-black/80 backdrop-blur-md flex flex-col justify-end"
            onClick={() => setInsightsOpen(false)}
          >
            <div
              className="bg-[#121524] rounded-t-3xl border-t border-white/15 max-h-[75%] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-purple-400" /> Story Analytics &amp; Viewers
                </h3>
                <button type="button" onClick={() => setInsightsOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto space-y-4 text-xs">
                <div className="grid grid-cols-4 gap-2 text-center">
                  {[
                    ['Views', story.viewersCount],
                    ['Reactions', story.reactionsCount],
                    ['Replies', story.repliesCount ?? replies.length],
                    ['Shares', story.sharesCount ?? 0],
                  ].map(([lbl, num]) => (
                    <div key={String(lbl)} className="rounded-xl bg-white/6 p-2.5">
                      <p className="font-display font-extrabold text-base tabular-nums">{num}</p>
                      <p className="text-[10px] text-white/55">{lbl}</p>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <p className="font-bold text-white/80">Viewers ({viewers.length})</p>
                  {viewers.length === 0 ? (
                    <p className="text-[11px] text-white/45">No other accounts have viewed this Story yet.</p>
                  ) : (
                    viewers.map((v) => {
                      const p = profilesMap[v.uid];
                      const react = reactions.find((r) => r.uid === v.uid);
                      return (
                        <div key={v.uid} className="flex items-center justify-between bg-white/5 px-3 py-2 rounded-xl">
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar src={p?.photoURL} name={p?.displayName} size="xs" />
                            <span className="truncate font-semibold">{p?.displayName || v.uid.slice(0, 8)}</span>
                          </div>
                          <span className="text-base">{react?.emoji || ''}</span>
                        </div>
                      );
                    })
                  )}
                </div>

                {replies.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-bold text-white/80">Replies ({replies.length})</p>
                    {replies.map((r) => (
                      <div key={r.id} className="bg-white/5 px-3 py-2 rounded-xl">
                        <p className="text-[10px] font-bold text-purple-300">
                          {profilesMap[r.authorUid]?.displayName || 'Member'}
                        </p>
                        <p className="text-xs text-white/90">{r.text}</p>
                      </div>
                    ))}
                  </div>
                )}

                {responses.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-bold text-white/80">Sticker Responses ({responses.length})</p>
                    {responses.map((resp) => (
                      <div key={resp.id} className="flex items-center justify-between bg-white/5 px-3 py-2 rounded-xl text-[11px]">
                        <span className="font-semibold text-white/80">
                          {profilesMap[resp.uid]?.displayName || 'Member'} ({resp.stickerKind})
                        </span>
                        <span className="text-pink-300 truncate max-w-[140px]">{resp.value}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Desktop Next Button */}
      {idx < stories.length - 1 && (
        <button
          type="button"
          onClick={goNext}
          className="hidden sm:flex ml-3 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center"
          aria-label="Next story"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}
    </div>
  );
}
