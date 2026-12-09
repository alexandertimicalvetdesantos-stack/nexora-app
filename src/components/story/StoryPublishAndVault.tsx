import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Globe,
  Users,
  Star,
  Lock,
  EyeOff,
  UserPlus,
  Share2,
  Repeat,
  Upload,
  RefreshCw,
  WifiOff,
  X,
  Trash2,
  BookmarkCheck,
  Archive,
  Clock,
  FileText,
  Shield,
  Calendar,
  Sparkles,
  Loader2,
  Edit3,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  limit,
} from 'firebase/firestore';
import { db, formatFirestoreError, formatRelativeTime, handleFirestoreError, isSafeUrl, OperationType } from '../../lib/firebase';
import { useNexora } from '../../context/NexoraContext';
import { Avatar } from '../Avatar';
import {
  compressImageFile,
  formatBytes,
  getFilterCss,
  serializeMusicTrack,
  uploadMediaWithProgress,
  type StorySettingsPayload,
} from '../../lib/storyMedia';
import { StoryDrawOverlay, StoryEffectOverlay } from './StoryEffectOverlay';
import { StoryStickerCard } from './StoryStickerCard';
import type { StoryEditorState } from './StoryCreativeEditor';
import type { StoryDoc } from '../../types';

interface StoryPublishStageProps {
  editorState: StoryEditorState;
  settings: StorySettingsPayload;
  onBack: () => void;
  onPublished: () => void;
  onSaveDraft: (state: StoryEditorState) => Promise<void>;
}

export function StoryPublishStage({
  editorState,
  settings,
  onBack,
  onPublished,
  onSaveDraft,
}: StoryPublishStageProps) {
  const { user, myProfile, profilesMap, getFriendUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const friends = useMemo(
    () =>
      getFriendUids(myUid)
        .map((id) => profilesMap[id])
        .filter(Boolean),
    [getFriendUids, myUid, profilesMap]
  );

  const [privacy, setPrivacy] = useState<'public' | 'friends' | 'close_friends' | 'custom'>(
    settings.defaultPrivacy
  );
  const [allowedUids, setAllowedUids] = useState<string[]>(settings.closeFriendUids);
  const [hiddenFromUids, setHiddenFromUids] = useState<string[]>(settings.hiddenFromUids);
  const [collaboratorUids, setCollaboratorUids] = useState<string[]>([]);
  const [isGlobal, setIsGlobal] = useState(false);
  const [allowReshare, setAllowReshare] = useState(settings.allowReshareDefault);
  const [allowRemix, setAllowRemix] = useState(settings.allowRemixDefault);
  const [saveToHighlight, setSaveToHighlight] = useState(false);
  const [highlightTitle, setHighlightTitle] = useState('Highlights');
  const [compressImages, setCompressImages] = useState(settings.autoCompress);
  const [caption, setCaption] = useState(editorState.caption);

  // Upload / network recovery state
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [savedBytesMsg, setSavedBytesMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [publishedOk, setPublishedOk] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      abortRef.current?.abort();
    };
  }, []);

  const toggleUid = (list: string[], setList: (v: string[]) => void, uid: string, max = 100) => {
    if (list.includes(uid)) setList(list.filter((id) => id !== uid));
    else setList([...list, uid].slice(0, max));
  };

  const handlePublish = async () => {
    if (!myUid) return;
    if (!navigator.onLine) {
      setErrorMsg('You are currently offline. Reconnect and tap Retry Publish, or save as Draft.');
      return;
    }
    if (privacy === 'custom' && allowedUids.length === 0) {
      showToast('Select at least one friend for Custom Audience.', 'info');
      return;
    }

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setUploading(true);
    setErrorMsg('');
    setProgress(4);

    try {
      let finalMediaUrl = editorState.mediaUrl;
      let finalKind = editorState.kind;
      let totalOrig = 0;
      let totalComp = 0;

      // Upload primary media if it is a local blob/File
      if (editorState.mediaFile && (!finalMediaUrl || finalMediaUrl.startsWith('blob:'))) {
        let fileToUpload = editorState.mediaFile;
        if (compressImages && fileToUpload.type.startsWith('image/')) {
          setStatusLabel('Compressing image for fast delivery...');
          const c = await compressImageFile(fileToUpload);
          fileToUpload = c.file;
          totalOrig += c.originalBytes;
          totalComp += c.compressedBytes;
        }
        setStatusLabel('Uploading primary media...');
        const [uploaded] = await uploadMediaWithProgress(
          [fileToUpload],
          (pct) => setProgress(Math.round(pct * 0.72)),
          ac.signal
        );
        if (!uploaded?.url) throw new Error('Primary media upload returned no URL.');
        finalMediaUrl = uploaded.url;
        finalKind = uploaded.mimeType.startsWith('video/') ? 'video' : 'photo';
      } else if (finalMediaUrl.startsWith('blob:')) {
        throw new Error('Local media file reference was lost. Return to Gallery to re-select.');
      }

      // Upload any extra multi-capture slides
      const extraUrls: string[] = [];
      if (editorState.extraItems.length > 0) {
        setStatusLabel(`Uploading ${editorState.extraItems.length} extra slide(s)...`);
        const toUpload: File[] = [];
        for (const item of editorState.extraItems) {
          if (item.file) {
            if (compressImages && item.file.type.startsWith('image/')) {
              const c = await compressImageFile(item.file);
              toUpload.push(c.file);
              totalOrig += c.originalBytes;
              totalComp += c.compressedBytes;
            } else {
              toUpload.push(item.file);
            }
          } else if (item.url && !item.url.startsWith('blob:')) {
            extraUrls.push(item.url);
          }
        }
        if (toUpload.length > 0) {
          const uploadedExtras = await uploadMediaWithProgress(
            toUpload,
            (pct) => setProgress(72 + Math.round(pct * 0.18)),
            ac.signal
          );
          uploadedExtras.forEach((u) => extraUrls.push(u.url));
        }
      }

      if (totalOrig > totalComp && totalOrig > 0) {
        const pctSaved = Math.round(((totalOrig - totalComp) / totalOrig) * 100);
        setSavedBytesMsg(`Saved ${formatBytes(totalOrig - totalComp)} (${pctSaved}%) via compression`);
      }

      setStatusLabel('Publishing Story to NEXORA...');
      setProgress(93);

      const finalMeta = {
        ...editorState.meta,
        extraMediaUrls: extraUrls.length > 0 ? extraUrls : undefined,
      };
      let studioMetaJson = JSON.stringify(finalMeta);
      if (studioMetaJson.length > 23500) {
        // Trim dense drawing points if needed to stay safely inside Firestore rule limit
        const slim = { ...finalMeta, drawStrokes: finalMeta.drawStrokes.slice(-12) };
        studioMetaJson = JSON.stringify(slim).slice(0, 23500);
      }

      const firstSticker = editorState.meta.stickers[0];
      const primaryText =
        caption.trim() ||
        editorState.meta.textLayers[0]?.text ||
        '';

      const docRef = await addDoc(collection(db, 'stories'), {
        authorUid: myUid,
        kind: finalMediaUrl ? finalKind : 'text',
        text: primaryText.slice(0, 400),
        bgStyle: editorState.bgCss.slice(0, 160),
        mediaUrl: finalMediaUrl.slice(0, 500),
        musicTrack: serializeMusicTrack(editorState.musicTrack),
        stickerType: firstSticker ? firstSticker.kind.slice(0, 30) : '',
        stickerText: firstSticker ? firstSticker.title.slice(0, 160) : '',
        location: (editorState.location || '').slice(0, 100),
        privacy,
        isHighlight: saveToHighlight,
        highlightTitle: saveToHighlight ? (highlightTitle.trim() || 'Highlights').slice(0, 40) : '',
        viewersCount: 0,
        reactionsCount: 0,
        repliesCount: 0,
        sharesCount: 0,
        isDraft: false,
        isArchived: false,
        isGlobal,
        allowReshare,
        allowRemix,
        allowedUids:
          privacy === 'custom'
            ? allowedUids
            : privacy === 'close_friends'
              ? settings.closeFriendUids
              : [],
        hiddenFromUids,
        collaboratorUids,
        studioMetaJson,
        expiresAtMs: Date.now() + 24 * 60 * 60 * 1000,
        createdAt: serverTimestamp(),
      });

      // Notify Duo/Group collaborators
      for (const cuid of collaboratorUids.slice(0, 8)) {
        try {
          await addDoc(collection(db, 'notifications'), {
            recipientUid: cuid,
            actorUid: myUid,
            kind: 'story_collab',
            title: `${myProfile?.displayName || 'A friend'} tagged you in a Story`,
            body: primaryText.slice(0, 120) || 'Tap to view your collaborative 24h Story.',
            targetId: docRef.id,
            isRead: false,
            createdAt: serverTimestamp(),
          });
        } catch {
          // non-blocking
        }
      }

      setProgress(100);
      setStatusLabel('Published!');
      setPublishedOk(true);
      showToast('Story published for 24 hours!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Publishing failed. Please retry.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setUploading(false);
    }
  };

  if (publishedOk) {
    return (
      <div className="w-full h-full bg-[#07080F] text-white flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-3xl bg-[#121524] border border-emerald-400/35 p-7 text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h2 className="font-display font-extrabold text-xl">Story Published!</h2>
          <p className="text-xs text-white/70 leading-relaxed">
            Your Story is now live for 24 hours with <strong className="text-white">{privacy.replace('_', ' ')}</strong> visibility
            {saveToHighlight ? ` and pinned to "${highlightTitle || 'Highlights'}".` : '.'}
          </p>
          {savedBytesMsg && (
            <p className="text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 rounded-xl py-1.5 px-3">
              {savedBytesMsg}
            </p>
          )}
          <button
            type="button"
            onClick={onPublished}
            className="w-full py-3 rounded-2xl nexora-gradient text-sm font-display font-bold shadow-lg"
          >
            Back to NEXORA Feed
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-[#07080F] text-white flex flex-col overflow-hidden">
      {/* Header */}
      <div className="shrink-0 px-4 py-3 border-b border-white/10 flex items-center justify-between">
        <button
          type="button"
          disabled={uploading}
          onClick={onBack}
          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
        >
          <ArrowLeft className="w-4 h-4" /> Edit
        </button>
        <div className="text-center">
          <h2 className="font-display font-bold text-sm">Preview &amp; Publish</h2>
          <p className="text-[10px] text-white/50">Step 3 of 3 · 24h Expiration</p>
        </div>
        <button
          type="button"
          disabled={uploading}
          onClick={() => void onSaveDraft({ ...editorState, caption })}
          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold disabled:opacity-40"
        >
          Save Draft
        </button>
      </div>

      {!isOnline && (
        <div className="px-4 py-2 bg-amber-500/20 border-b border-amber-400/35 text-amber-200 text-xs flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" /> Offline detected — uploads will recover once you reconnect.
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-[260px_1fr] gap-6 items-start">
          {/* Compact 9:16 Final Preview */}
          <div className="mx-auto w-[220px] sm:w-[250px] aspect-[9/16] rounded-3xl overflow-hidden relative shadow-2xl border border-white/15" style={{ background: editorState.bgCss }}>
            {editorState.mediaUrl && editorState.kind === 'photo' && (
              <img
                src={editorState.mediaUrl}
                alt="Final preview"
                className="absolute inset-0 w-full h-full object-cover"
                style={{ filter: getFilterCss(editorState.meta.filterId) }}
              />
            )}
            {editorState.mediaUrl && editorState.kind === 'video' && (
              <video
                src={editorState.mediaUrl}
                autoPlay
                muted
                loop
                playsInline
                className="absolute inset-0 w-full h-full object-cover"
                style={{ filter: getFilterCss(editorState.meta.filterId) }}
              />
            )}
            <StoryEffectOverlay effectId={editorState.meta.effectId} />
            <StoryDrawOverlay strokes={editorState.meta.drawStrokes} />
            {editorState.meta.textLayers.map((tl) => (
              <div
                key={tl.id}
                className="absolute z-10 px-2 py-0.5 rounded-lg font-display font-bold text-xs max-w-[85%] text-center pointer-events-none"
                style={{
                  left: `${tl.x}%`,
                  top: `${tl.y}%`,
                  transform: `translate(-50%, -50%) scale(${tl.scale * 0.72})`,
                  color: tl.color,
                  backgroundColor: tl.bgColor === 'transparent' ? 'transparent' : tl.bgColor,
                }}
              >
                {tl.text}
              </div>
            ))}
            {editorState.meta.stickers.slice(0, 2).map((st) => (
              <div
                key={st.id}
                className="absolute z-10 pointer-events-none"
                style={{
                  left: `${st.x}%`,
                  top: `${st.y}%`,
                  transform: `translate(-50%, -50%) scale(${st.scale * 0.62})`,
                }}
              >
                <StoryStickerCard sticker={st} />
              </div>
            ))}
          </div>

          {/* Publishing Controls */}
          <div className="space-y-4">
            {/* Caption */}
            <div className="rounded-2xl bg-[#121524] border border-white/10 p-4 space-y-2">
              <label className="text-xs font-display font-bold text-white/85">Caption / Alt Text</label>
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value.slice(0, 400))}
                placeholder="Add a short caption..."
                rows={2}
                className="w-full px-3 py-2 rounded-xl bg-white/8 border border-white/10 text-xs resize-none focus:outline-none focus:border-purple-400"
              />
            </div>

            {/* Audience Selector */}
            <div className="rounded-2xl bg-[#121524] border border-white/10 p-4 space-y-3">
              <h3 className="text-xs font-display font-bold text-white/85">Select Audience</h3>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['public', 'Public', 'Anyone on NEXORA', Globe],
                    ['friends', 'Friends', 'Mutual friends only', Users],
                    ['close_friends', 'Close Friends', `${settings.closeFriendUids.length} selected`, Star],
                    ['custom', 'Custom', 'Pick specific friends', Lock],
                  ] as const
                ).map(([id, title, sub, Icon]) => {
                  const active = privacy === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPrivacy(id)}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        active
                          ? id === 'close_friends'
                            ? 'bg-emerald-500/20 border-emerald-400 text-white'
                            : 'bg-purple-600/25 border-purple-400 text-white'
                          : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4 mb-1" />
                      <p className="text-xs font-bold">{title}</p>
                      <p className="text-[10px] text-white/55">{sub}</p>
                    </button>
                  );
                })}
              </div>

              {privacy === 'custom' && (
                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <p className="text-[11px] font-semibold text-white/70">Allow only these friends:</p>
                  {friends.length === 0 ? (
                    <p className="text-[11px] text-white/45">No mutual friends yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {friends.map((f) => {
                        const sel = allowedUids.includes(f.uid);
                        return (
                          <button
                            key={f.uid}
                            type="button"
                            onClick={() => toggleUid(allowedUids, setAllowedUids, f.uid)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                              sel ? 'bg-purple-600 border-purple-300' : 'bg-white/8 border-white/15'
                            }`}
                          >
                            {f.displayName}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Hide Story From */}
              {friends.length > 0 && privacy !== 'custom' && (
                <details className="pt-2 border-t border-white/10">
                  <summary className="text-[11px] font-semibold text-white/70 cursor-pointer flex items-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5" /> Hide Story From ({hiddenFromUids.length})
                  </summary>
                  <div className="flex flex-wrap gap-1.5 mt-2 max-h-24 overflow-y-auto">
                    {friends.map((f) => {
                      const sel = hiddenFromUids.includes(f.uid);
                      return (
                        <button
                          key={f.uid}
                          type="button"
                          onClick={() => toggleUid(hiddenFromUids, setHiddenFromUids, f.uid)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                            sel ? 'bg-rose-600/40 border-rose-400 text-rose-100' : 'bg-white/8 border-white/15'
                          }`}
                        >
                          {f.displayName}
                        </button>
                      );
                    })}
                  </div>
                </details>
              )}
            </div>

            {/* Collaboration & Permissions */}
            <div className="rounded-2xl bg-[#121524] border border-white/10 p-4 space-y-2.5 text-xs">
              <h3 className="font-display font-bold text-white/85">Collaboration &amp; Permissions</h3>

              {friends.length > 0 && (
                <div>
                  <p className="text-[11px] text-white/65 mb-1.5 flex items-center gap-1">
                    <UserPlus className="w-3.5 h-3.5 text-pink-400" /> Duo / Group Story Collaborators ({collaboratorUids.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {friends.map((f) => {
                      const sel = collaboratorUids.includes(f.uid);
                      return (
                        <button
                          key={f.uid}
                          type="button"
                          onClick={() => toggleUid(collaboratorUids, setCollaboratorUids, f.uid, 12)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                            sel ? 'bg-pink-600 border-pink-300' : 'bg-white/8 border-white/15'
                          }`}
                        >
                          @{f.username}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="flex items-center justify-between cursor-pointer pt-1">
                <span className="inline-flex items-center gap-2 text-white/85">
                  <Sparkles className="w-3.5 h-3.5 text-sky-400" /> Collaborative Global Story
                </span>
                <input
                  type="checkbox"
                  checked={isGlobal}
                  onChange={(e) => {
                    setIsGlobal(e.target.checked);
                    if (e.target.checked) setPrivacy('public');
                  }}
                  className="accent-purple-500"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="inline-flex items-center gap-2 text-white/85">
                  <Share2 className="w-3.5 h-3.5 text-purple-400" /> Allow Friends to Reshare
                </span>
                <input
                  type="checkbox"
                  checked={allowReshare}
                  onChange={(e) => setAllowReshare(e.target.checked)}
                  className="accent-purple-500"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="inline-flex items-center gap-2 text-white/85">
                  <Repeat className="w-3.5 h-3.5 text-orange-400" /> Allow Story Remix
                </span>
                <input
                  type="checkbox"
                  checked={allowRemix}
                  onChange={(e) => setAllowRemix(e.target.checked)}
                  className="accent-purple-500"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="inline-flex items-center gap-2 text-white/85">
                  <BookmarkCheck className="w-3.5 h-3.5 text-amber-400" /> Also Pin to Profile Highlight
                </span>
                <input
                  type="checkbox"
                  checked={saveToHighlight}
                  onChange={(e) => setSaveToHighlight(e.target.checked)}
                  className="accent-purple-500"
                />
              </label>
              {saveToHighlight && (
                <input
                  type="text"
                  value={highlightTitle}
                  onChange={(e) => setHighlightTitle(e.target.value.slice(0, 40))}
                  placeholder="Highlight collection name..."
                  className="w-full px-3 py-1.5 rounded-xl bg-white/8 border border-white/15 text-xs"
                />
              )}

              <label className="flex items-center justify-between cursor-pointer pt-1 border-t border-white/10">
                <span className="text-white/75">Smart Image Compression (Android Fast)</span>
                <input
                  type="checkbox"
                  checked={compressImages}
                  onChange={(e) => setCompressImages(e.target.checked)}
                  className="accent-purple-500"
                />
              </label>
            </div>

            {/* Real Upload Progress / Error / Publish Button */}
            {uploading && (
              <div className="rounded-2xl bg-purple-600/15 border border-purple-400/35 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-purple-300" />
                    {statusLabel || 'Uploading...'}
                  </span>
                  <span className="font-mono tabular-nums">{progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full nexora-gradient transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="text-[11px] text-rose-300 hover:underline"
                >
                  Cancel upload
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-400/40 p-3 text-xs text-rose-200 flex items-center justify-between gap-2">
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => void handlePublish()}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-rose-500 text-white font-bold inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={uploading}
              onClick={() => void handlePublish()}
              className="w-full py-3.5 rounded-2xl nexora-gradient text-white font-display font-extrabold text-sm shadow-xl shadow-purple-600/30 inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              {uploading ? 'Publishing Story...' : 'Publish Story (24h)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== STORY VAULT: DRAFTS, ARCHIVE, HIGHLIGHTS, MEMORY TIMELINE & PRIVACY ==================== */
interface StoryVaultPanelProps {
  initialTab: 'drafts' | 'archive' | 'highlights' | 'privacy';
  settings: StorySettingsPayload;
  onUpdateSettings: (patch: Partial<StorySettingsPayload>) => Promise<void>;
  onLoadDraft: (draftState: StoryEditorState) => void;
  onOpenStory?: (story: StoryDoc) => void;
  onClose: () => void;
}

interface DraftVaultDoc {
  id: string;
  title: string;
  payloadJson: string;
  updatedAt?: unknown;
}

export function StoryVaultPanel({
  initialTab,
  settings,
  onUpdateSettings,
  onLoadDraft,
  onOpenStory,
  onClose,
}: StoryVaultPanelProps) {
  const { user, profilesMap, getFriendUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [tab, setTab] = useState<'drafts' | 'archive' | 'highlights' | 'privacy'>(initialTab);
  const [drafts, setDrafts] = useState<DraftVaultDoc[]>([]);
  const [myStories, setMyStories] = useState<StoryDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [newHighlightName, setNewHighlightName] = useState('Memories');

  const friends = useMemo(
    () =>
      getFriendUids(myUid)
        .map((id) => profilesMap[id])
        .filter(Boolean),
    [getFriendUids, myUid, profilesMap]
  );

  useEffect(() => {
    if (!myUid) return;
    const unsubDrafts = onSnapshot(
      query(collection(db, 'userVault', myUid, 'items'), where('kind', '==', 'story_draft'), limit(40)),
      (snap) => {
        setDrafts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DraftVaultDoc, 'id'>) })));
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, `userVault/${myUid}/items`);
      }
    );

    const unsubStories = onSnapshot(
      query(collection(db, 'stories'), where('authorUid', '==', myUid), limit(80)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoryDoc, 'id'>) }));
        list.sort((a, b) => {
          const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          return bm - am;
        });
        setMyStories(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'stories')
    );

    return () => {
      unsubDrafts();
      unsubStories();
    };
  }, [myUid]);

  const highlights = myStories.filter((s) => s.isHighlight);
  const highlightGroups = useMemo(() => {
    const map = new Map<string, StoryDoc[]>();
    for (const s of highlights) {
      const key = s.highlightTitle?.trim() || 'Highlights';
      map.set(key, [...(map.get(key) || []), s]);
    }
    return Array.from(map.entries());
  }, [highlights]);

  const timelineGroups = useMemo(() => {
    const map = new Map<string, StoryDoc[]>();
    for (const s of myStories) {
      const ms = (s.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || Date.now();
      const label = new Date(ms).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      map.set(label, [...(map.get(label) || []), s]);
    }
    return Array.from(map.entries());
  }, [myStories]);

  const toggleSettingUid = (key: 'closeFriendUids' | 'hiddenFromUids', uid: string) => {
    const current = settings[key];
    const next = current.includes(uid) ? current.filter((x) => x !== uid) : [...current, uid];
    void onUpdateSettings({ [key]: next });
  };

  return (
    <div className="w-full h-full bg-[#090A14] text-white flex flex-col overflow-hidden">
      <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
        <h2 className="font-display font-bold text-base">Story Archive, Drafts &amp; Privacy</h2>
        <button type="button" onClick={onClose} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 py-2.5 flex gap-1.5 overflow-x-auto no-scrollbar border-b border-white/10">
        {(
          [
            ['drafts', 'Drafts', FileText, drafts.length],
            ['archive', 'Memory Timeline', Archive, myStories.length],
            ['highlights', 'Highlights', BookmarkCheck, highlights.length],
            ['privacy', 'Privacy', Shield, null],
          ] as const
        ).map(([id, label, Icon, count]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === id ? 'nexora-gradient text-white' : 'bg-white/8 text-white/75 hover:bg-white/15'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
            {count !== null && <span className="text-[10px] opacity-80">({count})</span>}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 max-w-4xl w-full mx-auto space-y-4">
        {tab === 'drafts' && (
          <>
            {loading ? (
              <div className="py-12 text-center text-xs text-white/55">Loading drafts...</div>
            ) : drafts.length === 0 ? (
              <div className="rounded-3xl bg-white/5 border border-white/10 p-8 text-center space-y-2">
                <FileText className="w-8 h-8 text-purple-400 mx-auto" />
                <p className="text-sm font-bold">No saved Story drafts</p>
                <p className="text-xs text-white/55">Tap Draft while editing any Story to resume later.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {drafts.map((d) => {
                  let parsed: StoryEditorState | null = null;
                  try {
                    parsed = JSON.parse(d.payloadJson) as StoryEditorState;
                  } catch {
                    parsed = null;
                  }
                  return (
                    <div key={d.id} className="rounded-2xl bg-white/6 border border-white/10 p-3 flex items-center gap-3">
                      <div
                        className="w-14 h-20 rounded-xl shrink-0 overflow-hidden"
                        style={{ background: parsed?.bgCss || '#3B0764' }}
                      >
                        {parsed?.mediaUrl && isSafeUrl(parsed.mediaUrl) && !parsed.mediaUrl.startsWith('blob:') && (
                          <img src={parsed.mediaUrl} alt="Draft" className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate">{d.title}</p>
                        <p className="text-[10px] text-white/50">{formatRelativeTime(d.updatedAt)}</p>
                        <div className="flex gap-1.5 mt-2">
                          {parsed && (
                            <button
                              type="button"
                              onClick={() => onLoadDraft(parsed!)}
                              className="px-2.5 py-1 rounded-lg nexora-gradient text-[10px] font-bold inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" /> Resume
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteDoc(doc(db, 'userVault', myUid, 'items', d.id));
                              showToast('Draft deleted.', 'info');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-[10px] font-semibold"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === 'archive' && (
          <div className="space-y-5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newHighlightName}
                onChange={(e) => setNewHighlightName(e.target.value.slice(0, 40))}
                placeholder="Highlight title when pinning..."
                className="flex-1 px-3 py-2 rounded-xl bg-white/8 border border-white/10 text-xs"
              />
            </div>
            {timelineGroups.length === 0 ? (
              <div className="rounded-3xl bg-white/5 border border-white/10 p-8 text-center space-y-2">
                <Calendar className="w-8 h-8 text-pink-400 mx-auto" />
                <p className="text-sm font-bold">Your Story Memory Timeline is empty</p>
                <p className="text-xs text-white/55">Every Story you publish appears here automatically—even after 24h expiration.</p>
              </div>
            ) : (
              timelineGroups.map(([month, items]) => (
                <div key={month} className="space-y-2">
                  <h3 className="text-xs font-display font-bold text-white/70 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-purple-400" /> {month} ({items.length})
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {items.map((st) => {
                      const expired = st.expiresAtMs <= Date.now();
                      return (
                        <div
                          key={st.id}
                          className="relative aspect-[9/16] rounded-2xl overflow-hidden border border-white/15 flex flex-col justify-between p-2"
                          style={{ background: st.bgStyle || '#3B0764' }}
                        >
                          {st.mediaUrl && isSafeUrl(st.mediaUrl) && (
                            st.kind === 'video' ? (
                              <video src={st.mediaUrl} muted playsInline preload="metadata" className="absolute inset-0 w-full h-full object-cover" />
                            ) : (
                              <img src={st.mediaUrl} alt="Archived story" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                            )
                          )}
                          <div className="relative z-10 flex items-center justify-between gap-1">
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/65 ${expired ? 'text-white/70' : 'text-emerald-300'}`}>
                              {expired ? 'Archived' : 'Live 24h'}
                            </span>
                            {st.isHighlight && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/85 text-zinc-950">
                                ★
                              </span>
                            )}
                          </div>
                          <div className="relative z-10 space-y-1 bg-black/60 backdrop-blur-xs rounded-xl p-1.5">
                            <p className="text-[10px] font-semibold truncate">{st.text || st.kind}</p>
                            <div className="flex items-center gap-1">
                              {onOpenStory && (
                                <button
                                  type="button"
                                  onClick={() => onOpenStory(st)}
                                  className="flex-1 py-1 rounded bg-white/15 text-[9px] font-bold"
                                >
                                  View
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await updateDoc(doc(db, 'stories', st.id), {
                                      isHighlight: !st.isHighlight,
                                      highlightTitle: !st.isHighlight ? (newHighlightName.trim() || 'Highlights').slice(0, 40) : '',
                                    });
                                    showToast(st.isHighlight ? 'Removed from Highlights.' : 'Pinned to Highlights!', 'success');
                                  } catch (err) {
                                    showToast(formatFirestoreError(err).message, 'error');
                                    handleFirestoreError(err, OperationType.UPDATE, `stories/${st.id}`);
                                  }
                                }}
                                className="p-1 rounded bg-white/15 hover:bg-amber-500/40"
                                title="Toggle Highlight"
                              >
                                <BookmarkCheck className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await deleteDoc(doc(db, 'stories', st.id));
                                    showToast('Story deleted permanently.', 'info');
                                  } catch (err) {
                                    showToast(formatFirestoreError(err).message, 'error');
                                    handleFirestoreError(err, OperationType.DELETE, `stories/${st.id}`);
                                  }
                                }}
                                className="p-1 rounded bg-rose-500/30"
                                title="Delete"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'highlights' && (
          <div className="space-y-4">
            {highlightGroups.length === 0 ? (
              <div className="rounded-3xl bg-white/5 border border-white/10 p-8 text-center space-y-2">
                <BookmarkCheck className="w-8 h-8 text-amber-400 mx-auto" />
                <p className="text-sm font-bold">No Highlights yet</p>
                <p className="text-xs text-white/55">Pin stories from the Memory Timeline or while publishing to keep them permanently on your profile.</p>
              </div>
            ) : (
              highlightGroups.map(([title, list]) => (
                <div key={title} className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-sm">★ {title}</h3>
                    <span className="text-[11px] text-white/55">{list.length} {list.length === 1 ? 'story' : 'stories'}</span>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
                    {list.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onOpenStory?.(st)}
                        className="shrink-0 w-24 aspect-[9/16] rounded-xl overflow-hidden relative border border-amber-400/40"
                        style={{ background: st.bgStyle || '#3B0764' }}
                      >
                        {st.mediaUrl && isSafeUrl(st.mediaUrl) && (
                          <img src={st.mediaUrl} alt={title} className="w-full h-full object-cover" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'privacy' && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
              <h3 className="font-display font-bold text-sm">Default Story Privacy</h3>
              <select
                value={settings.defaultPrivacy}
                onChange={(e) =>
                  void onUpdateSettings({
                    defaultPrivacy: e.target.value as StorySettingsPayload['defaultPrivacy'],
                  })
                }
                className="w-full px-3 py-2.5 rounded-xl bg-white/10 border border-white/15 text-xs"
              >
                <option value="friends" className="bg-zinc-900">Mutual Friends</option>
                <option value="public" className="bg-zinc-900">Public</option>
                <option value="close_friends" className="bg-zinc-900">Close Friends</option>
                <option value="custom" className="bg-zinc-900">Custom Audience</option>
              </select>

              <label className="flex items-center justify-between cursor-pointer">
                <span>Allow Resharing by default</span>
                <input
                  type="checkbox"
                  checked={settings.allowReshareDefault}
                  onChange={(e) => void onUpdateSettings({ allowReshareDefault: e.target.checked })}
                  className="accent-purple-500"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Allow Story Remix by default</span>
                <input
                  type="checkbox"
                  checked={settings.allowRemixDefault}
                  onChange={(e) => void onUpdateSettings({ allowRemixDefault: e.target.checked })}
                  className="accent-purple-500"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Auto-Compress photos before upload</span>
                <input
                  type="checkbox"
                  checked={settings.autoCompress}
                  onChange={(e) => void onUpdateSettings({ autoCompress: e.target.checked })}
                  className="accent-purple-500"
                />
              </label>
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2.5">
              <h3 className="font-display font-bold text-sm text-emerald-300">
                ★ Close Friends List ({settings.closeFriendUids.length})
              </h3>
              {friends.length === 0 ? (
                <p className="text-white/50">Connect with mutual friends first to build your Close Friends list.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {friends.map((f) => {
                    const active = settings.closeFriendUids.includes(f.uid);
                    return (
                      <button
                        key={f.uid}
                        type="button"
                        onClick={() => toggleSettingUid('closeFriendUids', f.uid)}
                        className="w-full flex items-center justify-between p-2 rounded-xl bg-white/5 hover:bg-white/10"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar src={f.photoURL} name={f.displayName} size="xs" />
                          <span className="truncate font-semibold">{f.displayName}</span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            active ? 'bg-emerald-500 text-zinc-950' : 'bg-white/10 text-white/60'
                          }`}
                        >
                          {active ? 'Close Friend' : 'Add'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2.5">
              <h3 className="font-display font-bold text-sm text-rose-300">
                Hide Story From ({settings.hiddenFromUids.length})
              </h3>
              {friends.length === 0 ? (
                <p className="text-white/50">No friends to hide stories from.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {friends.map((f) => {
                    const active = settings.hiddenFromUids.includes(f.uid);
                    return (
                      <button
                        key={f.uid}
                        type="button"
                        onClick={() => toggleSettingUid('hiddenFromUids', f.uid)}
                        className="w-full flex items-center justify-between p-2 rounded-xl bg-white/5 hover:bg-white/10"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar src={f.photoURL} name={f.displayName} size="xs" />
                          <span className="truncate font-semibold">{f.displayName}</span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            active ? 'bg-rose-500 text-white' : 'bg-white/10 text-white/60'
                          }`}
                        >
                          {active ? 'Hidden' : 'Allowed'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
