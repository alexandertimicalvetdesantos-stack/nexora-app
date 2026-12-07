import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Undo2,
  Redo2,
  Type,
  Smile,
  Music2,
  Sparkles,
  Brush,
  Palette,
  Frame,
  SlidersHorizontal,
  Play,
  Pause,
  Wand2,
  Scissors,
  LayoutGrid,
  Grid3x3,
  Film,
  Volume2,
  VolumeX,
  Search,
  Trash2,
  Plus,
  Square,
  Loader2,
  Languages,
  Mic,
  Orbit,
  Zap,
  Eraser,
  Save,
  RotateCcw,
  Check,
  Radio,
} from 'lucide-react';
import { searchMusicCatalogue, streamNexoraAI } from '../../lib/api';
import { useNexora } from '../../context/NexoraContext';
import {
  COLLAGE_LAYOUTS,
  DEFAULT_STORY_META,
  KINETIC_GIF_BADGES,
  STORY_ANIMATIONS,
  STORY_BACKGROUNDS,
  STORY_EFFECTS,
  STORY_FILTERS,
  STORY_FRAMES,
  STORY_TEMPLATES,
  TEXT_STYLES,
  composeCollageFile,
  formatTimer,
  getFilterCss,
  makeId,
  processBackdropCanvas,
  type LocalMediaItem,
  type StoryDrawStroke,
  type StorySticker,
  type StoryStickerKind,
  type StoryStudioMeta,
  type StoryTextLayer,
} from '../../lib/storyMedia';
import { StoryDrawOverlay, StoryEffectOverlay } from './StoryEffectOverlay';
import { StoryStickerCard } from './StoryStickerCard';
import type { MusicTrack } from '../../types';

export type EditorToolTab =
  | null
  | 'templates'
  | 'effects'
  | 'music'
  | 'collage'
  | 'stickers'
  | 'gifs'
  | 'text'
  | 'draw'
  | 'backgrounds'
  | 'frames'
  | 'filters'
  | 'animations'
  | 'video'
  | 'ai'
  | 'future';

export interface StoryEditorState {
  kind: 'text' | 'photo' | 'video';
  mediaUrl: string;
  mediaFile?: File;
  extraItems: LocalMediaItem[];
  bgCss: string;
  caption: string;
  location: string;
  musicTrack: MusicTrack | null;
  meta: StoryStudioMeta;
}

interface StoryCreativeEditorProps {
  initialState: StoryEditorState;
  initialTool?: EditorToolTab;
  onBack: () => void;
  onSaveDraft: (state: StoryEditorState) => Promise<void>;
  onProceedToPublish: (state: StoryEditorState) => void;
}

const SWATCHES = ['#FFFFFF', '#09090B', '#A855F7', '#EC4899', '#F97316', '#FACC15', '#22C55E', '#38BDF8', '#FB7185'];
const MUSIC_CATEGORIES = [
  { id: 'all', label: 'Trending', q: 'trending pop' },
  { id: 'nepal', label: 'Nepali', q: 'nepali' },
  { id: 'india', label: 'Bollywood', q: 'hindi bollywood' },
  { id: 'chill', label: 'Chill / Lo-Fi', q: 'lofi chill' },
  { id: 'hiphop', label: 'Hip-Hop', q: 'hip hop beats' },
  { id: 'sports', label: 'Matchday', q: 'epic workout' },
  { id: 'acoustic', label: 'Acoustic', q: 'acoustic indie' },
];
const TARGET_LANGS = ['Nepali', 'Hindi', 'Spanish', 'French', 'Arabic', 'Japanese', 'Korean', 'German'];

export function StoryCreativeEditor({
  initialState,
  initialTool = null,
  onBack,
  onSaveDraft,
  onProceedToPublish,
}: StoryCreativeEditorProps) {
  const { showToast } = useNexora();

  const [state, setState] = useState<StoryEditorState>(initialState);
  const [history, setHistory] = useState<StoryEditorState[]>([initialState]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [activeTool, setActiveTool] = useState<EditorToolTab>(initialTool);
  const [savingDraft, setSavingDraft] = useState(false);

  // Selected overlay for drag/scale/delete
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragInfo, setDragInfo] = useState<{
    kind: 'text' | 'sticker';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Drawing state
  const [drawTool, setDrawTool] = useState<'pen' | 'neon' | 'highlighter' | 'eraser'>('pen');
  const [drawColor, setDrawColor] = useState('#FFFFFF');
  const [drawSize, setDrawSize] = useState(5);
  const [activeStroke, setActiveStroke] = useState<StoryDrawStroke | null>(null);

  // Text composer state
  const [textDraft, setTextDraft] = useState('');
  const [textStyleId, setTextStyleId] = useState('modern');
  const [textColor, setTextColor] = useState('#FFFFFF');
  const [textBg, setTextBg] = useState('transparent');
  const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right'>('center');

  // Sticker builder state
  const [stickerKind, setStickerKind] = useState<StoryStickerKind>('poll');
  const [stTitle, setStTitle] = useState('');
  const [stOpt1, setStOpt1] = useState('Yes');
  const [stOpt2, setStOpt2] = useState('No');
  const [stOpt3, setStOpt3] = useState('');
  const [stCorrect, setStCorrect] = useState(0);
  const [stEmoji, setStEmoji] = useState('🔥');
  const [stUrl, setStUrl] = useState('');
  const [stTargetIso, setStTargetIso] = useState(() =>
    new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16)
  );

  // Music Studio state
  const [musicQuery, setMusicQuery] = useState('');
  const [musicRegion, setMusicRegion] = useState('all');
  const [musicResults, setMusicResults] = useState<MusicTrack[]>([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState('');
  const [musicPlaying, setMusicPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Collage builder state
  const [collageLayout, setCollageLayout] = useState<'2v' | '2h' | '3t' | '4g' | '6g'>('2v');
  const [collagePhotos, setCollagePhotos] = useState<string[]>(() => {
    const urls: string[] = [];
    if (initialState.kind === 'photo' && initialState.mediaUrl) urls.push(initialState.mediaUrl);
    initialState.extraItems.filter((i) => i.kind === 'photo').forEach((i) => urls.push(i.url));
    return urls;
  });
  const [collageBusy, setCollageBusy] = useState(false);

  // Video editor playback
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoDuration, setVideoDuration] = useState(15);
  const [videoTime, setVideoTime] = useState(0);
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [subCueText, setSubCueText] = useState('');
  const [subCueFrom, setSubCueFrom] = useState(0);
  const [subCueTo, setSubCueTo] = useState(4);

  // AI Story Studio state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLang, setAiLang] = useState('Nepali');
  const [aiOutput, setAiOutput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiProviderMeta, setAiProviderMeta] = useState('');
  const [bgTolerance, setBgTolerance] = useState(58);
  const [bgReplaceColor, setBgReplaceColor] = useState('#3B0764');
  const [canvasBusy, setCanvasBusy] = useState(false);
  const [voiceRate, setVoiceRate] = useState(1);
  const [dictating, setDictating] = useState(false);
  const aiAbortRef = useRef<AbortController | null>(null);

  // 3D tilt preview
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [chapterTitle, setChapterTitle] = useState('');
  const [chapterNote, setChapterNote] = useState('');

  const stageRef = useRef<HTMLDivElement | null>(null);

  const commit = useCallback(
    (updater: (prev: StoryEditorState) => StoryEditorState) => {
      setState((prev) => {
        const next = updater(prev);
        setHistory((h) => [...h.slice(0, historyIdx + 1), next].slice(-25));
        setHistoryIdx((idx) => Math.min(24, idx + 1));
        return next;
      });
    },
    [historyIdx]
  );

  const canUndo = historyIdx > 0;
  const canRedo = historyIdx < history.length - 1;

  const undo = () => {
    if (!canUndo) return;
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    setState(history[nextIdx]);
  };

  const redo = () => {
    if (!canRedo) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    setState(history[nextIdx]);
  };

  // Sync video editor playback properties
  const vEdits = state.meta.videoEdits || DEFAULT_STORY_META.videoEdits!;
  const mClip = state.meta.musicClip || DEFAULT_STORY_META.musicClip!;

  useEffect(() => {
    const v = videoRef.current;
    if (!v || state.kind !== 'video') return;
    v.playbackRate = vEdits.speed || 1;
    v.muted = Boolean(vEdits.muteOriginal);
    v.volume = Math.max(0, Math.min(1, vEdits.volume ?? 1));
  }, [state.kind, vEdits.speed, vEdits.muteOriginal, vEdits.volume]);

  // Reverse playback experimental frame stepper
  useEffect(() => {
    const v = videoRef.current;
    if (!v || state.kind !== 'video' || !vEdits.reversePreview || !videoPlaying) return;
    v.pause();
    const id = window.setInterval(() => {
      const start = vEdits.trimStart || 0;
      const end = Math.min(videoDuration, vEdits.trimEnd || videoDuration);
      const next = v.currentTime - 0.1 * (vEdits.speed || 1);
      v.currentTime = next <= start ? end : next;
      setVideoTime(v.currentTime);
    }, 100);
    return () => window.clearInterval(id);
  }, [state.kind, vEdits.reversePreview, vEdits.trimStart, vEdits.trimEnd, vEdits.speed, videoDuration, videoPlaying]);

  // Cleanup audio & AI streams on unmount
  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
      audioRef.current?.pause();
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  // Load initial trending music when opening Music Studio
  const runMusicSearch = useCallback(async (q: string, region: string) => {
    setMusicLoading(true);
    setMusicError('');
    try {
      const res = await searchMusicCatalogue(q || 'trending pop', region);
      setMusicResults(res.tracks);
    } catch (err) {
      setMusicError(err instanceof Error ? err.message : 'Unable to search music.');
    } finally {
      setMusicLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTool === 'music' && musicResults.length === 0 && !musicLoading) {
      void runMusicSearch('trending pop', 'all');
    }
  }, [activeTool, musicLoading, musicResults.length, runMusicSearch]);

  const toggleMusicPreview = (track: MusicTrack) => {
    if (!track.previewUrl) {
      showToast('No licensed audio preview URL available for this track.', 'info');
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.src === track.previewUrl && !audio.paused) {
      audio.pause();
      setMusicPlaying(false);
      return;
    }
    audio.src = track.previewUrl;
    audio.currentTime = mClip.startSec || 0;
    audio.volume = mClip.volume ?? 0.85;
    void audio
      .play()
      .then(() => setMusicPlaying(true))
      .catch(() => showToast('Tap again to play audio preview.', 'info'));
  };

  // Dragging text/stickers on stage
  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;

    if (state.meta.is3DStory && !dragInfo && !activeStroke) {
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      setTilt({ rx: -ny * 12, ry: nx * 12 });
    }

    if (activeTool === 'draw' && activeStroke) {
      const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      setActiveStroke((prev) => (prev ? { ...prev, points: [...prev.points, { x, y }] } : null));
      return;
    }

    if (!dragInfo) return;
    const dx = ((e.clientX - dragInfo.startX) / rect.width) * 100;
    const dy = ((e.clientY - dragInfo.startY) / rect.height) * 100;
    const nx = Math.max(8, Math.min(92, dragInfo.origX + dx));
    const ny = Math.max(8, Math.min(92, dragInfo.origY + dy));
    setState((prev) => ({
      ...prev,
      meta: {
        ...prev.meta,
        textLayers:
          dragInfo.kind === 'text'
            ? prev.meta.textLayers.map((t) => (t.id === dragInfo.id ? { ...t, x: nx, y: ny } : t))
            : prev.meta.textLayers,
        stickers:
          dragInfo.kind === 'sticker'
            ? prev.meta.stickers.map((s) => (s.id === dragInfo.id ? { ...s, x: nx, y: ny } : s))
            : prev.meta.stickers,
      },
    }));
  };

  const handleStagePointerUp = () => {
    if (activeStroke) {
      if (activeStroke.points.length >= 2) {
        const finalized = activeStroke;
        commit((prev) => ({
          ...prev,
          meta: { ...prev.meta, drawStrokes: [...prev.meta.drawStrokes, finalized] },
        }));
      }
      setActiveStroke(null);
    }
    if (dragInfo) {
      setDragInfo(null);
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'draw') return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setActiveStroke({
      id: makeId('drw'),
      tool: drawTool,
      color: drawColor,
      size: drawSize,
      points: [{ x, y }],
    });
  };

  const addTextLayer = () => {
    const clean = textDraft.trim();
    if (!clean) return;
    const layer: StoryTextLayer = {
      id: makeId('txt'),
      text: clean.slice(0, 180),
      x: 50,
      y: 44 + (state.meta.textLayers.length % 3) * 8,
      scale: 1,
      rotate: 0,
      styleId: textStyleId,
      color: textColor,
      bgColor: textBg,
      align: textAlign,
      animation: 'pop',
    };
    commit((prev) => ({
      ...prev,
      meta: { ...prev.meta, textLayers: [...prev.meta.textLayers, layer] },
    }));
    setSelectedId(layer.id);
    setTextDraft('');
  };

  const addSticker = () => {
    const sticker: StorySticker = {
      id: makeId('stk'),
      kind: stickerKind,
      x: 50,
      y: 66,
      scale: 1,
      title: stTitle.trim() || (stickerKind === 'poll' ? 'Your pick?' : stickerKind === 'quiz' ? 'Quick quiz' : stickerKind === 'question' ? 'Ask me anything' : stickerKind === 'slider' ? 'Rate this!' : stickerKind === 'countdown' ? 'Big Drop' : stickerKind === 'location' ? 'Kathmandu, Nepal' : stickerKind === 'hashtag' ? 'NEXORA' : stickerKind === 'add_yours' ? 'Show your view right now' : stickerKind === 'choose_path' ? 'Choose Chapter 2' : 'Open Link'),
      options:
        stickerKind === 'poll' || stickerKind === 'quiz' || stickerKind === 'choose_path'
          ? [stOpt1.trim() || 'Option 1', stOpt2.trim() || 'Option 2', ...(stOpt3.trim() ? [stOpt3.trim()] : [])]
          : undefined,
      correctIndex: stickerKind === 'quiz' ? stCorrect : undefined,
      emoji: stEmoji,
      targetIso: stickerKind === 'countdown' ? stTargetIso : undefined,
      url: stickerKind === 'link' || stickerKind === 'creator_link' ? stUrl.trim() : undefined,
      handle: stickerKind === 'mention' ? stTitle.trim().replace(/^@/, '') || 'friend' : undefined,
    };
    commit((prev) => ({
      ...prev,
      location: stickerKind === 'location' ? sticker.title : prev.location,
      meta: {
        ...prev.meta,
        stickers: [...prev.meta.stickers, sticker],
        addYoursPrompt: stickerKind === 'add_yours' ? sticker.title : prev.meta.addYoursPrompt,
      },
    }));
    setSelectedId(sticker.id);
    setStTitle('');
    showToast('Sticker added! Drag it anywhere on the preview.', 'success');
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    commit((prev) => ({
      ...prev,
      meta: {
        ...prev.meta,
        textLayers: prev.meta.textLayers.filter((t) => t.id !== selectedId),
        stickers: prev.meta.stickers.filter((s) => s.id !== selectedId),
      },
    }));
    setSelectedId(null);
  };

  const scaleSelected = (delta: number) => {
    if (!selectedId) return;
    commit((prev) => ({
      ...prev,
      meta: {
        ...prev.meta,
        textLayers: prev.meta.textLayers.map((t) =>
          t.id === selectedId ? { ...t, scale: Math.max(0.6, Math.min(2.2, +(t.scale + delta).toFixed(2))) } : t
        ),
        stickers: prev.meta.stickers.map((s) =>
          s.id === selectedId ? { ...s, scale: Math.max(0.6, Math.min(1.8, +(s.scale + delta).toFixed(2))) } : s
        ),
      },
    }));
  };

  const applyTemplate = (tpl: (typeof STORY_TEMPLATES)[number]) => {
    commit((prev) => ({
      ...prev,
      bgCss: tpl.bgCss,
      meta: {
        ...prev.meta,
        templateId: tpl.id,
        filterId: tpl.filterId,
        effectId: tpl.effectId,
        frameId: tpl.frameId,
        animationId: tpl.animationId,
        textLayers: [
          {
            id: makeId('txt'),
            text: tpl.text,
            x: 50,
            y: 34,
            scale: 1,
            rotate: 0,
            styleId: tpl.textStyleId,
            color: tpl.id === 'minimal-quote' ? '#18181B' : '#FFFFFF',
            bgColor: 'transparent',
            align: 'center',
            animation: 'pop',
          },
        ],
        stickers: tpl.sticker ? [{ ...tpl.sticker, id: makeId('stk') }] : prev.meta.stickers,
      },
    }));
    showToast(`Applied "${tpl.label}" template!`, 'success');
  };

  // Real Streaming AI Story Studio call
  const runAiTask = async (
    task:
      | 'story_maker'
      | 'caption'
      | 'hashtags'
      | 'subtitles'
      | 'layout'
      | 'translate'
      | 'text_design'
      | 'director'
  ) => {
    if (aiBusy) return;
    aiAbortRef.current?.abort();
    const ac = new AbortController();
    aiAbortRef.current = ac;
    setAiBusy(true);
    setAiError('');
    setAiOutput('');
    setAiProviderMeta('');

    const seed =
      aiPrompt.trim() ||
      state.caption.trim() ||
      state.meta.textLayers.map((t) => t.text).join(' ') ||
      'a vibrant NEXORA story moment with friends';

    const promptMap: Record<typeof task, string> = {
      story_maker: `Create a punchy 24h social Story concept for: "${seed}". Return: 1) Short bold headline (max 7 words), 2) 1-sentence caption, 3) Suggested poll question with 2 options, 4) Mood/filter suggestion.`,
      caption: `Write 3 short, natural, engaging social Story captions (under 18 words each) for: "${seed}".`,
      hashtags: `Generate 10 high-relevance hashtags (single line, space separated) for a social Story about: "${seed}".`,
      subtitles: `Format timed Story subtitles (0-3s, 3-6s, 6-9s) for this voice/story line: "${seed}". Keep each line concise.`,
      layout: `Suggest 3 visual composition & sticker placement layouts for a 9:16 vertical Story about: "${seed}".`,
      translate: `Translate this Story text naturally into ${aiLang} (return the translation cleanly on the first line): "${seed}"`,
      text_design: `Suggest the best headline treatment (wording, font style: Modern/Neon/Editorial/2040, color pairing) for a Story about: "${seed}".`,
      director: `Act as an AI Story Director. Write a fast 3-shot 15-second vertical Story script (Shot 1, Shot 2, Shot 3 with framing + audio vibe) for: "${seed}".`,
    };

    try {
      let buf = '';
      const res = await streamNexoraAI({
        mode:
          task === 'caption'
            ? 'caption'
            : task === 'hashtags'
              ? 'hashtags'
              : task === 'translate'
                ? 'translate'
                : task === 'subtitles'
                  ? 'subtitles'
                  : 'chat',
        prompt: promptMap[task],
        language: task === 'translate' ? aiLang : undefined,
        signal: ac.signal,
        onMeta: (m) => setAiProviderMeta(`${m.provider} · ${m.model}`),
        onToken: (_delta, full) => {
          buf = full;
          setAiOutput(full);
        },
      });
      if (!buf && res.text) setAiOutput(res.text);
      if (task === 'translate') {
        const translated = (buf || res.text).split('\n').find((l) => l.trim())?.trim() || '';
        if (translated) {
          commit((prev) => ({
            ...prev,
            meta: {
              ...prev.meta,
              translations: { ...prev.meta.translations, [aiLang]: translated },
            },
          }));
        }
      }
      if (res.ttftMs) {
        setAiProviderMeta((p) => `${p || res.model} · ${res.ttftMs}ms TTFT`);
      }
    } catch (err) {
      if (ac.signal.aborted) return;
      setAiError(
        err instanceof Error
          ? err.message
          : 'AI request failed. Check server API key configuration in Secrets.'
      );
    } finally {
      setAiBusy(false);
    }
  };

  // Real Canvas Photo processing (Enhance / Green Screen / Remove BG / Replace BG)
  const runCanvasTool = async (mode: 'enhance' | 'green_screen' | 'remove_bg' | 'replace_bg') => {
    if (state.kind !== 'photo' || !state.mediaUrl) {
      showToast('Load or capture a photo first to use this tool.', 'info');
      return;
    }
    setCanvasBusy(true);
    try {
      const processed = await processBackdropCanvas(state.mediaUrl, mode, bgReplaceColor, bgTolerance);
      const url = URL.createObjectURL(processed);
      commit((prev) => ({ ...prev, mediaFile: processed, mediaUrl: url }));
      showToast(
        mode === 'enhance'
          ? 'Photo enhanced!'
          : mode === 'remove_bg'
            ? 'Backdrop cutout applied (client-side chroma/edge).'
            : 'Backdrop replaced!',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image processing failed.', 'error');
    } finally {
      setCanvasBusy(false);
    }
  };

  // Web Speech API live voiceover preview (experimental browser-supported)
  const speakVoiceover = () => {
    const text = state.meta.voiceoverText?.trim() || aiPrompt.trim() || state.caption.trim();
    if (!text) {
      showToast('Enter voiceover text first.', 'info');
      return;
    }
    if (!('speechSynthesis' in window)) {
      showToast('Browser Speech Synthesis is not supported on this device.', 'error');
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = voiceRate;
    window.speechSynthesis.speak(u);
    commit((prev) => ({ ...prev, meta: { ...prev.meta, voiceoverText: text } }));
  };

  // Web Speech API subtitle dictation
  const startSubtitleDictation = () => {
    const SR =
      (window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void } }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void } }).webkitSpeechRecognition;
    if (!SR) {
      showToast('Speech-to-text is not supported in this browser. Type text to generate AI subtitles.', 'info');
      return;
    }
    try {
      const rec = new SR();
      rec.lang = 'en-US';
      setDictating(true);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          commit((prev) => ({
            ...prev,
            meta: {
              ...prev.meta,
              subtitles: [
                ...prev.meta.subtitles,
                { id: makeId('sub'), fromSec: Math.floor(videoTime), toSec: Math.floor(videoTime) + 4, text: transcript },
              ],
            },
          }));
          showToast('Added spoken subtitle cue!', 'success');
        }
      };
      rec.onend = () => setDictating(false);
      rec.onerror = () => {
        setDictating(false);
        showToast('Could not capture microphone speech.', 'error');
      };
      rec.start();
    } catch {
      setDictating(false);
    }
  };

  const frameClass = STORY_FRAMES.find((f) => f.id === state.meta.frameId)?.className || '';
  const animClass = STORY_ANIMATIONS.find((a) => a.id === state.meta.animationId)?.className || '';
  const cropClass =
    vEdits.cropMode === 'contain'
      ? 'object-contain'
      : vEdits.cropMode === 'square'
        ? 'object-cover aspect-square my-auto'
        : vEdits.cropMode === 'portrait45'
          ? 'object-cover aspect-[4/5] my-auto'
          : vEdits.cropMode === 'wide169'
            ? 'object-cover aspect-video my-auto'
            : 'object-cover';

  const activeSubtitle = useMemo(() => {
    if (state.meta.subtitles.length === 0) return null;
    if (state.kind !== 'video') return state.meta.subtitles[0];
    return (
      state.meta.subtitles.find((s) => videoTime >= s.fromSec && videoTime <= s.toSec) ||
      null
    );
  }, [state.kind, state.meta.subtitles, videoTime]);

  const toolButtons: Array<{ id: Exclude<EditorToolTab, null>; label: string; icon: typeof Type }> = [
    { id: 'text', label: 'Text', icon: Type },
    { id: 'stickers', label: 'Stickers', icon: Smile },
    { id: 'music', label: 'Music', icon: Music2 },
    { id: 'ai', label: 'AI Studio', icon: Wand2 },
    { id: 'effects', label: 'Effects', icon: Sparkles },
    { id: 'filters', label: 'Filters', icon: SlidersHorizontal },
    { id: 'draw', label: 'Draw', icon: Brush },
    { id: 'templates', label: 'Templates', icon: LayoutGrid },
    { id: 'gifs', label: 'GIFs', icon: Zap },
    { id: 'collage', label: 'Collage', icon: Grid3x3 },
    { id: 'backgrounds', label: 'Bg', icon: Palette },
    { id: 'frames', label: 'Frames', icon: Frame },
    { id: 'animations', label: 'Motion', icon: Play },
    ...(state.kind === 'video' ? [{ id: 'video' as const, label: 'Video Edit', icon: Scissors }] : []),
    { id: 'future', label: '2040 Lab', icon: Orbit },
  ];

  const allStrokes = activeStroke ? [...state.meta.drawStrokes, activeStroke] : state.meta.drawStrokes;

  return (
    <div className="w-full h-full bg-[#07080F] text-white flex flex-col lg:flex-row overflow-hidden">
      <audio
        ref={audioRef}
        onTimeUpdate={() => {
          const a = audioRef.current;
          if (!a) return;
          if (mClip.endSec > mClip.startSec && a.currentTime >= mClip.endSec) {
            a.currentTime = mClip.startSec;
          }
        }}
        onEnded={() => setMusicPlaying(false)}
      />

      {/* ==================== LEFT / MAIN 9:16 PREVIEW STAGE ==================== */}
      <div className="flex-1 flex flex-col min-h-0 relative">
        {/* Top Editor Header */}
        <div className="shrink-0 px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 bg-[#0B0D17]/95 border-b border-white/10">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center"
              aria-label="Back to Camera"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canUndo}
              onClick={undo}
              title="Undo"
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 disabled:opacity-35 flex items-center justify-center"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={redo}
              title="Redo"
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 disabled:opacity-35 flex items-center justify-center"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-white/65">
            <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300">2. Edit Story</span>
            {state.extraItems.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-white">
                +{state.extraItems.length} slides
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={savingDraft}
              onClick={async () => {
                setSavingDraft(true);
                try {
                  await onSaveDraft(state);
                } finally {
                  setSavingDraft(false);
                }
              }}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{savingDraft ? 'Saving...' : 'Draft'}</span>
            </button>
            <button
              type="button"
              onClick={() => onProceedToPublish(state)}
              className="px-4 py-2 rounded-xl nexora-gradient text-xs font-display font-bold inline-flex items-center gap-1 shadow-lg shadow-purple-600/25"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Centered 9:16 Interactive Canvas */}
        <div className="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 overflow-hidden">
          <div
            ref={stageRef}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerLeave={() => {
              handleStagePointerUp();
              setTilt({ rx: 0, ry: 0 });
            }}
            onClick={() => activeTool !== 'draw' && setSelectedId(null)}
            className={`relative h-full max-h-[74vh] aspect-[9/16] rounded-3xl overflow-hidden shadow-2xl select-none flex items-center justify-center ${
              activeTool === 'draw' ? 'cursor-crosshair touch-none' : ''
            } ${frameClass}`}
            style={{
              background: state.bgCss,
              transform: state.meta.is3DStory
                ? `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`
                : undefined,
              transition: dragInfo || activeStroke ? 'none' : 'transform 180ms ease-out',
            }}
          >
            {/* Base Media */}
            {state.mediaUrl && state.kind === 'photo' && (
              <img
                src={state.mediaUrl}
                alt="Story preview"
                draggable={false}
                className={`absolute inset-0 w-full h-full object-cover ${
                  state.meta.livingPhoto ? 'story-anim-ken-burns' : animClass
                }`}
                style={{ filter: getFilterCss(state.meta.filterId) }}
              />
            )}

            {state.mediaUrl && state.kind === 'video' && (
              <video
                ref={videoRef}
                src={state.mediaUrl}
                autoPlay
                loop
                playsInline
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) {
                    setVideoDuration(d);
                    if (!state.meta.videoEdits?.trimEnd || state.meta.videoEdits.trimEnd > d) {
                      setState((prev) => ({
                        ...prev,
                        meta: {
                          ...prev.meta,
                          videoEdits: { ...(prev.meta.videoEdits || DEFAULT_STORY_META.videoEdits!), trimEnd: +d.toFixed(1) },
                        },
                      }));
                    }
                  }
                }}
                onTimeUpdate={(e) => {
                  const v = e.currentTarget;
                  setVideoTime(v.currentTime);
                  if (!vEdits.reversePreview && vEdits.trimEnd > vEdits.trimStart && v.currentTime >= vEdits.trimEnd) {
                    v.currentTime = vEdits.trimStart;
                  }
                }}
                className={`w-full h-full ${cropClass} ${animClass}`}
                style={{
                  filter: getFilterCss(state.meta.filterId),
                  transform: vEdits.zoom && vEdits.zoom !== 1 ? `scale(${vEdits.zoom})` : undefined,
                }}
              />
            )}

            {/* Reality Effect Overlay */}
            <StoryEffectOverlay effectId={state.meta.effectId} />

            {/* Freehand Drawing Overlay */}
            <StoryDrawOverlay strokes={allStrokes} />

            {/* Music Badge & Optional Lyrics Card */}
            {state.musicTrack && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1 pointer-events-none max-w-[90%]">
                <div className="px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/20 text-[11px] font-semibold inline-flex items-center gap-1.5 truncate max-w-full">
                  <Music2 className="w-3 h-3 text-pink-400 shrink-0" />
                  <span className="truncate">
                    {state.musicTrack.title} · {state.musicTrack.artist}
                  </span>
                </div>
                {mClip.showLyricsCard && mClip.lyricsText && (
                  <p className="px-3 py-1 rounded-xl bg-black/45 text-[11px] font-display italic text-white/95 text-center">
                    “{mClip.lyricsText}”
                  </p>
                )}
              </div>
            )}

            {/* Interactive Chapters Pill */}
            {(state.meta.chapters?.length || 0) > 0 && (
              <div className="absolute top-12 left-3 z-10 flex flex-wrap gap-1 pointer-events-none">
                {state.meta.chapters!.map((ch, idx) => (
                  <span
                    key={ch.id}
                    className="px-2 py-0.5 rounded-full bg-black/55 text-[9px] font-bold border border-white/20"
                  >
                    Ch.{idx + 1} {ch.title}
                  </span>
                ))}
              </div>
            )}

            {/* Draggable Text Layers */}
            {state.meta.textLayers.map((tl) => {
              if (
                state.kind === 'video' &&
                tl.showFromSec !== undefined &&
                tl.showToSec !== undefined &&
                (videoTime < tl.showFromSec || videoTime > tl.showToSec)
              ) {
                return null;
              }
              const styleCls = TEXT_STYLES.find((s) => s.id === tl.styleId)?.className || TEXT_STYLES[0].className;
              const isSel = selectedId === tl.id;
              return (
                <div
                  key={tl.id}
                  onPointerDown={(e) => {
                    if (activeTool === 'draw') return;
                    e.stopPropagation();
                    setSelectedId(tl.id);
                    setDragInfo({
                      kind: 'text',
                      id: tl.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: tl.x,
                      origY: tl.y,
                    });
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute z-10 max-w-[86%] px-3 py-1.5 rounded-xl cursor-move touch-none ${styleCls} ${
                    isSel ? 'ring-2 ring-purple-400 ring-offset-2 ring-offset-black/20' : ''
                  }`}
                  style={{
                    left: `${tl.x}%`,
                    top: `${tl.y}%`,
                    transform: `translate(-50%, -50%) scale(${tl.scale}) rotate(${tl.rotate}deg)`,
                    color: tl.color,
                    backgroundColor: tl.bgColor === 'transparent' ? 'transparent' : tl.bgColor,
                    textAlign: tl.align,
                    fontSize: '1.2rem',
                    textShadow: tl.bgColor === 'transparent' ? '0 2px 10px rgba(0,0,0,0.6)' : 'none',
                  }}
                >
                  {tl.text}
                </div>
              );
            })}

            {/* Draggable Interactive Stickers */}
            {state.meta.stickers.map((st) => {
              const isSel = selectedId === st.id;
              return (
                <div
                  key={st.id}
                  onPointerDown={(e) => {
                    if (activeTool === 'draw') return;
                    e.stopPropagation();
                    setSelectedId(st.id);
                    setDragInfo({
                      kind: 'sticker',
                      id: st.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: st.x,
                      origY: st.y,
                    });
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute z-10 cursor-move touch-none rounded-2xl ${
                    isSel ? 'ring-2 ring-pink-400 ring-offset-2 ring-offset-black/20' : ''
                  }`}
                  style={{
                    left: `${st.x}%`,
                    top: `${st.y}%`,
                    transform: `translate(-50%, -50%) scale(${st.scale})`,
                  }}
                >
                  <StoryStickerCard sticker={st} />
                </div>
              );
            })}

            {/* Active Subtitle Overlay */}
            {activeSubtitle && (
              <div className="absolute bottom-10 inset-x-4 z-10 text-center pointer-events-none">
                <span className="inline-block px-3 py-1 rounded-lg bg-black/75 text-white text-xs font-semibold">
                  {activeSubtitle.text}
                </span>
              </div>
            )}

            {/* Badges for Boomerang / Living Photo / 3D / Sync */}
            <div className="absolute bottom-2.5 left-3 z-10 flex items-center gap-1.5 pointer-events-none">
              {state.meta.boomerangLoop && (
                <span className="px-2 py-0.5 rounded-full bg-black/60 text-[9px] font-bold">∞ Boomerang</span>
              )}
              {state.meta.livingPhoto && (
                <span className="px-2 py-0.5 rounded-full bg-purple-600/80 text-[9px] font-bold">Living Photo</span>
              )}
              {state.meta.is3DStory && (
                <span className="px-2 py-0.5 rounded-full bg-sky-600/80 text-[9px] font-bold">3D Tilt</span>
              )}
              {state.meta.liveSyncRoomId && (
                <span className="px-2 py-0.5 rounded-full bg-pink-600/80 text-[9px] font-bold">Sync Live</span>
              )}
            </div>

            {/* Selected Layer Quick Action Bar */}
            {selectedId && (
              <div
                className="absolute bottom-3 right-3 z-20 flex items-center gap-1 bg-black/80 backdrop-blur-md rounded-full px-2 py-1 border border-white/20"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => scaleSelected(-0.15)}
                  className="px-1.5 text-xs font-bold hover:text-purple-300"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => scaleSelected(0.15)}
                  className="px-1.5 text-xs font-bold hover:text-purple-300"
                >
                  A+
                </button>
                <button
                  type="button"
                  onClick={deleteSelected}
                  className="p-1 text-rose-400 hover:text-rose-300"
                  title="Remove layer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Horizontal Tool Ribbon */}
        <div className="shrink-0 bg-[#0B0D17] border-t border-white/10 px-2.5 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-safe">
          {toolButtons.map((tb) => {
            const Icon = tb.icon;
            const active = activeTool === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setActiveTool(active ? null : tb.id)}
                className={`shrink-0 px-3 py-1.5 rounded-xl flex flex-col items-center gap-0.5 min-w-[58px] transition-all ${
                  active
                    ? 'nexora-gradient text-white shadow'
                    : 'bg-white/6 text-white/75 hover:bg-white/12 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-semibold whitespace-nowrap">{tb.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ==================== ACTIVE TOOL INSPECTOR PANEL ==================== */}
      {activeTool && (
        <aside className="shrink-0 w-full lg:w-[370px] max-h-[44vh] lg:max-h-full bg-[#0F1220] border-t lg:border-t-0 lg:border-l border-white/12 flex flex-col overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
            <h3 className="font-display font-bold text-sm capitalize">
              {activeTool === 'ai'
                ? 'AI Story Studio'
                : activeTool === 'gifs'
                  ? 'Kinetic GIF Stickers'
                  : activeTool === 'video'
                    ? 'Advanced Video Editor'
                    : activeTool === 'future'
                      ? 'Next-Gen 2040 Lab'
                      : activeTool}
            </h3>
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="text-xs font-semibold text-purple-300 hover:text-white"
            >
              Done
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* TEXT TOOL */}
            {activeTool === 'text' && (
              <>
                <textarea
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value.slice(0, 180))}
                  placeholder="Write styled story text..."
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-purple-400 resize-none"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {TEXT_STYLES.map((ts) => (
                    <button
                      key={ts.id}
                      type="button"
                      onClick={() => setTextStyleId(ts.id)}
                      className={`py-2 px-1 rounded-xl text-[11px] border ${ts.className} ${
                        textStyleId === ts.id ? 'bg-purple-600 border-purple-300' : 'bg-white/8 border-white/10'
                      }`}
                    >
                      {ts.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setTextColor(c)}
                        className={`w-6 h-6 rounded-full border-2 ${textColor === c ? 'border-white scale-110' : 'border-white/20'}`}
                        style={{ backgroundColor: c }}
                        aria-label={`Text color ${c}`}
                      />
                    ))}
                  </div>
                  <div className="flex gap-1">
                    {(['left', 'center', 'right'] as const).map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => setTextAlign(a)}
                        className={`px-2 py-1 rounded text-[10px] uppercase font-bold ${
                          textAlign === a ? 'bg-purple-600' : 'bg-white/10'
                        }`}
                      >
                        {a[0]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="text-white/60">Backdrop:</span>
                  {['transparent', 'rgba(0,0,0,0.6)', 'rgba(124,58,237,0.85)', 'rgba(255,255,255,0.92)'].map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => {
                        setTextBg(bg);
                        if (bg.includes('255,255,255')) setTextColor('#09090B');
                      }}
                      className={`px-2 py-1 rounded-lg border ${textBg === bg ? 'border-purple-400' : 'border-white/15'}`}
                      style={{ background: bg === 'transparent' ? 'none' : bg, color: bg.includes('255,255') ? '#000' : '#fff' }}
                    >
                      {bg === 'transparent' ? 'None' : bg.includes('0,0,0') ? 'Dark' : bg.includes('124') ? 'Purple' : 'White'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={addTextLayer}
                  className="w-full py-2.5 rounded-xl nexora-gradient text-xs font-display font-bold"
                >
                  Add Text Layer
                </button>
                <div className="pt-2 border-t border-white/10">
                  <label className="text-[11px] font-semibold text-white/70">Story Caption (accessible &amp; translatable)</label>
                  <input
                    type="text"
                    value={state.caption}
                    onChange={(e) => setState((prev) => ({ ...prev, caption: e.target.value.slice(0, 400) }))}
                    placeholder="Optional caption text..."
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/8 border border-white/10 text-xs"
                  />
                </div>
              </>
            )}

            {/* STICKERS TOOL (ALL 12+ INTERACTIVE STICKERS) */}
            {activeTool === 'stickers' && (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['poll', 'Poll'],
                      ['quiz', 'Quiz'],
                      ['question', 'Questions'],
                      ['slider', 'Emoji Slider'],
                      ['countdown', 'Countdown'],
                      ['mention', '@Mention'],
                      ['location', 'Location'],
                      ['hashtag', '#Hashtag'],
                      ['link', 'Link'],
                      ['add_yours', 'Add Yours'],
                      ['creator_link', 'Creator Link'],
                      ['reaction', 'Reaction'],
                      ['choose_path', 'Choose Path'],
                    ] as Array<[StoryStickerKind, string]>
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setStickerKind(k)}
                      className={`py-2 px-2 rounded-xl text-[11px] font-semibold border ${
                        stickerKind === k ? 'bg-purple-600 border-purple-300 text-white' : 'bg-white/8 border-white/10 text-white/80'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="space-y-2 rounded-2xl bg-white/5 border border-white/10 p-3">
                  <input
                    type="text"
                    value={stTitle}
                    onChange={(e) => setStTitle(e.target.value.slice(0, 120))}
                    placeholder={
                      stickerKind === 'mention'
                        ? '@username'
                        : stickerKind === 'location'
                          ? 'City or place (e.g. Achham, Nepal)'
                          : stickerKind === 'hashtag'
                            ? 'Hashtag (e.g. NEXORA2040)'
                            : 'Sticker title / question...'
                    }
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs"
                  />
                  {(stickerKind === 'poll' || stickerKind === 'quiz' || stickerKind === 'choose_path') && (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={stOpt1}
                        onChange={(e) => setStOpt1(e.target.value)}
                        placeholder="Option 1"
                        className="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs"
                      />
                      <input
                        type="text"
                        value={stOpt2}
                        onChange={(e) => setStOpt2(e.target.value)}
                        placeholder="Option 2"
                        className="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs"
                      />
                      {stickerKind === 'quiz' && (
                        <>
                          <input
                            type="text"
                            value={stOpt3}
                            onChange={(e) => setStOpt3(e.target.value)}
                            placeholder="Option 3 (optional)"
                            className="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs"
                          />
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="text-white/70">Correct answer:</span>
                            {[0, 1, 2].map((i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => setStCorrect(i)}
                                className={`px-2 py-0.5 rounded font-bold ${stCorrect === i ? 'bg-emerald-500 text-white' : 'bg-white/10'}`}
                              >
                                {['A', 'B', 'C'][i]}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  {(stickerKind === 'slider' || stickerKind === 'reaction') && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {['🔥', '❤️', '😂', '😮', '⚽', '🎉', '✨', '💯', '👏'].map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setStEmoji(em)}
                          className={`text-lg p-1 rounded-lg ${stEmoji === em ? 'bg-purple-600' : 'bg-white/10'}`}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}
                  {stickerKind === 'countdown' && (
                    <input
                      type="datetime-local"
                      value={stTargetIso}
                      onChange={(e) => setStTargetIso(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs"
                    />
                  )}
                  {(stickerKind === 'link' || stickerKind === 'creator_link') && (
                    <input
                      type="url"
                      value={stUrl}
                      onChange={(e) => setStUrl(e.target.value)}
                      placeholder="https://example.com"
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs"
                    />
                  )}
                  <button
                    type="button"
                    onClick={addSticker}
                    className="w-full py-2.5 rounded-xl nexora-gradient text-xs font-display font-bold"
                  >
                    Place Sticker on Story
                  </button>
                </div>
              </>
            )}

            {/* KINETIC GIF STICKERS */}
            {activeTool === 'gifs' && (
              <>
                <p className="text-[11px] text-white/60 leading-relaxed">
                  Built-in animated kinetic reaction badges (zero external tracking). Connect an optional GIPHY or Tenor API key on the server for third-party GIF search.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {KINETIC_GIF_BADGES.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        const st: StorySticker = {
                          id: makeId('gif'),
                          kind: 'gif_badge',
                          x: 50,
                          y: 55,
                          scale: 1,
                          title: b.label,
                          emoji: b.emoji,
                          theme: b.id,
                        };
                        commit((prev) => ({
                          ...prev,
                          meta: { ...prev.meta, stickers: [...prev.meta.stickers, st] },
                        }));
                        setSelectedId(st.id);
                      }}
                      className={`py-3 px-3 rounded-2xl bg-gradient-to-r ${b.accent} text-white font-display font-black text-xs flex items-center justify-center gap-1.5 shadow hover:scale-[1.02] transition-transform`}
                    >
                      <span className="text-base">{b.emoji}</span>
                      <span>{b.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* MUSIC STUDIO */}
            {activeTool === 'music' && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runMusicSearch(musicQuery, musicRegion);
                  }}
                  className="flex gap-1.5"
                >
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={musicQuery}
                      onChange={(e) => setMusicQuery(e.target.value)}
                      placeholder="Search licensed 30s previews..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs"
                    />
                  </div>
                  <button type="submit" className="px-3 py-2 rounded-xl nexora-gradient text-xs font-bold">
                    Go
                  </button>
                </form>

                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {MUSIC_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setMusicRegion(cat.id === 'nepal' || cat.id === 'india' ? cat.id : 'all');
                        setMusicQuery(cat.q);
                        void runMusicSearch(cat.q, cat.id === 'nepal' || cat.id === 'india' ? cat.id : 'all');
                      }}
                      className="shrink-0 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-semibold"
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Selected Music Timeline, Trim, Volume & Lyrics Sticker */}
                {state.musicTrack && (
                  <div className="rounded-2xl bg-purple-600/15 border border-purple-400/35 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{state.musicTrack.title}</p>
                        <p className="text-[10px] text-white/65 truncate">{state.musicTrack.artist}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleMusicPreview(state.musicTrack!)}
                          className="p-1.5 rounded-lg bg-white/15"
                        >
                          {musicPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            audioRef.current?.pause();
                            setMusicPlaying(false);
                            commit((p) => ({ ...p, musicTrack: null }));
                          }}
                          className="p-1.5 rounded-lg bg-white/10 text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[10px]">
                      <label className="space-y-1">
                        <span className="text-white/70">Start: {mClip.startSec}s</span>
                        <input
                          type="range"
                          min={0}
                          max={25}
                          value={mClip.startSec}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setState((p) => ({
                              ...p,
                              meta: {
                                ...p.meta,
                                musicClip: { ...mClip, startSec: val, endSec: Math.max(val + 3, mClip.endSec) },
                              },
                            }));
                          }}
                          className="w-full accent-purple-500"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-white/70">End: {mClip.endSec}s</span>
                        <input
                          type="range"
                          min={3}
                          max={30}
                          value={mClip.endSec}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setState((p) => ({
                              ...p,
                              meta: {
                                ...p.meta,
                                musicClip: { ...mClip, endSec: Math.max(mClip.startSec + 3, val) },
                              },
                            }));
                          }}
                          className="w-full accent-pink-500"
                        />
                      </label>
                    </div>

                    <label className="block text-[10px] space-y-1">
                      <span className="text-white/70">Music Volume: {Math.round(mClip.volume * 100)}%</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={mClip.volume}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (audioRef.current) audioRef.current.volume = v;
                          setState((p) => ({
                            ...p,
                            meta: { ...p.meta, musicClip: { ...mClip, volume: v } },
                          }));
                        }}
                        className="w-full accent-orange-500"
                      />
                    </label>

                    <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mClip.showLyricsCard}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            meta: { ...p.meta, musicClip: { ...mClip, showLyricsCard: e.target.checked } },
                          }))
                        }
                        className="accent-purple-500"
                      />
                      <span>Show Licensed Lyrics / Caption Card</span>
                    </label>
                    {mClip.showLyricsCard && (
                      <input
                        type="text"
                        value={mClip.lyricsText || ''}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            meta: { ...p.meta, musicClip: { ...mClip, lyricsText: e.target.value.slice(0, 120) } },
                          }))
                        }
                        placeholder="Enter short licensed lyric line or vibe note..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px]"
                      />
                    )}
                  </div>
                )}

                <p className="text-[10px] text-white/45">
                  Streaming 30s licensed previews via Apple iTunes Search API. No unauthorized music downloads.
                </p>

                {musicLoading && (
                  <div className="py-6 flex items-center justify-center gap-2 text-xs text-white/60">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading tracks...
                  </div>
                )}
                {musicError && <p className="text-xs text-rose-400">{musicError}</p>}

                <div className="space-y-1.5">
                  {musicResults.map((t) => {
                    const selected = state.musicTrack?.trackId === t.trackId;
                    return (
                      <div
                        key={t.trackId}
                        className={`flex items-center gap-2.5 p-2 rounded-xl border ${
                          selected ? 'bg-purple-600/25 border-purple-400' : 'bg-white/5 border-white/10'
                        }`}
                      >
                        {t.artworkUrl ? (
                          <img src={t.artworkUrl} alt={t.title} className="w-10 h-10 rounded-lg object-cover shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                            <Music2 className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate">{t.title}</p>
                          <p className="text-[10px] text-white/55 truncate">{t.artist}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleMusicPreview(t)}
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                          title="Preview 30s"
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            commit((p) => ({ ...p, musicTrack: t }));
                            showToast(`Added "${t.title}" to Story`, 'success');
                          }}
                          className="px-2.5 py-1.5 rounded-lg nexora-gradient text-[10px] font-bold"
                        >
                          {selected ? <Check className="w-3.5 h-3.5" /> : 'Use'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* DRAW TOOL */}
            {activeTool === 'draw' && (
              <>
                <p className="text-xs text-white/70">Draw directly on the 9:16 story canvas.</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['pen', 'Pen'],
                      ['neon', 'Neon'],
                      ['highlighter', 'Glow'],
                      ['eraser', 'Fade'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDrawTool(id)}
                      className={`py-2 rounded-xl text-xs font-semibold border ${
                        drawTool === id ? 'bg-purple-600 border-purple-300' : 'bg-white/8 border-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setDrawColor(c)}
                      className={`w-7 h-7 rounded-full border-2 ${drawColor === c ? 'border-white scale-110' : 'border-white/20'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <label className="block text-xs space-y-1">
                  <span className="text-white/70">Brush Size: {drawSize}</span>
                  <input
                    type="range"
                    min={2}
                    max={18}
                    value={drawSize}
                    onChange={(e) => setDrawSize(Number(e.target.value))}
                    className="w-full accent-purple-500"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      commit((p) => ({
                        ...p,
                        meta: { ...p.meta, drawStrokes: p.meta.drawStrokes.slice(0, -1) },
                      }))
                    }
                    className="py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Undo Stroke
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      commit((p) => ({ ...p, meta: { ...p.meta, drawStrokes: [] } }))
                    }
                    className="py-2 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Eraser className="w-3.5 h-3.5" /> Clear All
                  </button>
                </div>
              </>
            )}

            {/* TEMPLATES */}
            {activeTool === 'templates' && (
              <div className="grid grid-cols-2 gap-2.5">
                {STORY_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="rounded-2xl overflow-hidden border border-white/15 hover:border-purple-400 text-left transition-all active:scale-95"
                  >
                    <div
                      className="h-24 p-2.5 flex flex-col justify-between"
                      style={{ background: tpl.bgCss }}
                    >
                      <span className="self-start text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/40 text-white">
                        {tpl.tag}
                      </span>
                      <p className={`text-[11px] font-bold leading-tight ${tpl.id === 'minimal-quote' ? 'text-zinc-900' : 'text-white'}`}>
                        {tpl.text}
                      </p>
                    </div>
                    <div className="px-2.5 py-1.5 bg-white/5 text-[11px] font-semibold">
                      {tpl.label}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* EFFECTS */}
            {activeTool === 'effects' && (
              <div className="grid grid-cols-2 gap-2">
                {STORY_EFFECTS.map((ef) => (
                  <button
                    key={ef.id}
                    type="button"
                    onClick={() =>
                      commit((p) => ({ ...p, meta: { ...p.meta, effectId: ef.id } }))
                    }
                    className={`p-3 rounded-2xl border text-left flex items-center justify-between ${
                      state.meta.effectId === ef.id
                        ? 'bg-purple-600/30 border-purple-400'
                        : 'bg-white/6 border-white/10 hover:bg-white/12'
                    }`}
                  >
                    <span className="text-xs font-semibold">
                      {ef.icon} {ef.label}
                    </span>
                    {ef.badge && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/15 text-purple-200">
                        {ef.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* FILTERS */}
            {activeTool === 'filters' && (
              <div className="grid grid-cols-2 gap-2">
                {STORY_FILTERS.map((fl) => (
                  <button
                    key={fl.id}
                    type="button"
                    onClick={() =>
                      commit((p) => ({ ...p, meta: { ...p.meta, filterId: fl.id } }))
                    }
                    className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                      state.meta.filterId === fl.id
                        ? 'bg-purple-600/30 border-purple-400'
                        : 'bg-white/6 border-white/10 hover:bg-white/12'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full shrink-0 border border-white/30" style={{ background: fl.dot }} />
                    <span className="text-xs font-semibold truncate">{fl.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* BACKGROUNDS */}
            {activeTool === 'backgrounds' && (
              <div className="grid grid-cols-2 gap-2">
                {STORY_BACKGROUNDS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => commit((p) => ({ ...p, bgCss: bg.css }))}
                    className={`h-16 rounded-2xl border-2 flex items-end p-2 text-[11px] font-bold ${
                      state.bgCss === bg.css ? 'border-white' : 'border-transparent'
                    }`}
                    style={{ background: bg.css, color: bg.id === 'minimal-cream' ? '#18181B' : '#fff' }}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
            )}

            {/* FRAMES */}
            {activeTool === 'frames' && (
              <div className="grid grid-cols-2 gap-2">
                {STORY_FRAMES.map((fr) => (
                  <button
                    key={fr.id}
                    type="button"
                    onClick={() => commit((p) => ({ ...p, meta: { ...p.meta, frameId: fr.id } }))}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold ${
                      state.meta.frameId === fr.id
                        ? 'bg-purple-600/30 border-purple-400'
                        : 'bg-white/6 border-white/10 hover:bg-white/12'
                    }`}
                  >
                    {fr.label}
                  </button>
                ))}
              </div>
            )}

            {/* ANIMATIONS */}
            {activeTool === 'animations' && (
              <div className="grid grid-cols-2 gap-2">
                {STORY_ANIMATIONS.map((an) => (
                  <button
                    key={an.id}
                    type="button"
                    onClick={() => commit((p) => ({ ...p, meta: { ...p.meta, animationId: an.id } }))}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold ${
                      state.meta.animationId === an.id
                        ? 'bg-purple-600/30 border-purple-400'
                        : 'bg-white/6 border-white/10 hover:bg-white/12'
                    }`}
                  >
                    {an.label}
                  </button>
                ))}
              </div>
            )}

            {/* COLLAGE BUILDER */}
            {activeTool === 'collage' && (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {COLLAGE_LAYOUTS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setCollageLayout(l.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                        collageLayout === l.id ? 'bg-purple-600 border-purple-300' : 'bg-white/8 border-white/10'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
                <label className="block w-full py-2.5 rounded-xl border border-dashed border-white/30 text-center text-xs font-semibold cursor-pointer hover:bg-white/5">
                  <Plus className="w-4 h-4 inline mr-1" /> Add Photos ({collagePhotos.length} loaded)
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const fs = e.target.files;
                      if (!fs) return;
                      const urls = Array.from(fs).map((f) => URL.createObjectURL(f));
                      setCollagePhotos((prev) => [...prev, ...urls].slice(0, 6));
                    }}
                  />
                </label>
                {collagePhotos.length > 0 && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {collagePhotos.map((u, idx) => (
                      <div key={idx} className="relative aspect-square rounded-lg overflow-hidden">
                        <img src={u} alt={`Slot ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setCollagePhotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 bg-black/75 rounded-full p-0.5"
                        >
                          <Trash2 className="w-3 h-3 text-rose-400" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  disabled={collagePhotos.length < 2 || collageBusy}
                  onClick={async () => {
                    setCollageBusy(true);
                    try {
                      const file = await composeCollageFile(collagePhotos, collageLayout);
                      const url = URL.createObjectURL(file);
                      commit((p) => ({ ...p, kind: 'photo', mediaFile: file, mediaUrl: url }));
                      showToast('Collage merged into 1080×1920 Story!', 'success');
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Collage failed.', 'error');
                    } finally {
                      setCollageBusy(false);
                    }
                  }}
                  className="w-full py-2.5 rounded-xl nexora-gradient text-xs font-display font-bold disabled:opacity-45"
                >
                  {collageBusy ? 'Merging Collage...' : 'Render Collage'}
                </button>
              </>
            )}

            {/* ADVANCED VIDEO EDITOR */}
            {activeTool === 'video' && state.kind === 'video' && (
              <div className="space-y-3.5 text-xs">
                <div className="flex items-center justify-between bg-white/5 rounded-xl p-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const v = videoRef.current;
                      if (!v) return;
                      if (videoPlaying) {
                        v.pause();
                        setVideoPlaying(false);
                      } else {
                        if (!vEdits.reversePreview) void v.play();
                        setVideoPlaying(true);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-purple-600 font-bold inline-flex items-center gap-1"
                  >
                    {videoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {videoPlaying ? 'Pause' : 'Preview'}
                  </button>
                  <span className="font-mono text-[11px] tabular-nums">
                    {formatTimer(videoTime)} / {formatTimer(videoDuration)}
                  </span>
                </div>

                {/* Trim Start / End */}
                <div className="space-y-2 rounded-xl bg-white/5 p-3">
                  <p className="font-bold text-[11px] text-white/80">Trim Timeline</p>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-white/60">Start: {vEdits.trimStart.toFixed(1)}s</span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.5, videoDuration - 0.5)}
                      step={0.1}
                      value={vEdits.trimStart}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setState((p) => ({
                          ...p,
                          meta: {
                            ...p.meta,
                            videoEdits: { ...vEdits, trimStart: val, trimEnd: Math.max(val + 0.5, vEdits.trimEnd) },
                          },
                        }));
                      }}
                      className="w-full accent-purple-500"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-white/60">End: {Math.min(videoDuration, vEdits.trimEnd).toFixed(1)}s</span>
                    <input
                      type="range"
                      min={0.5}
                      max={videoDuration}
                      step={0.1}
                      value={Math.min(videoDuration, vEdits.trimEnd)}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setState((p) => ({
                          ...p,
                          meta: {
                            ...p.meta,
                            videoEdits: { ...vEdits, trimEnd: Math.max(vEdits.trimStart + 0.5, val) },
                          },
                        }));
                      }}
                      className="w-full accent-pink-500"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const splitAt = Math.max(vEdits.trimStart + 0.5, Math.min(vEdits.trimEnd - 0.5, videoTime));
                      const clips = [
                        { id: makeId('clp'), label: 'Clip 1', url: state.mediaUrl, startSec: vEdits.trimStart, endSec: +splitAt.toFixed(1), durationSec: videoDuration, transition: vEdits.transition },
                        { id: makeId('clp'), label: 'Clip 2', url: state.mediaUrl, startSec: +splitAt.toFixed(1), endSec: vEdits.trimEnd, durationSec: videoDuration, transition: vEdits.transition },
                      ];
                      commit((p) => ({ ...p, meta: { ...p.meta, videoEdits: { ...vEdits, clips } } }));
                      showToast(`Split at ${splitAt.toFixed(1)}s into 2 segments!`, 'success');
                    }}
                    className="w-full py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Scissors className="w-3.5 h-3.5" /> Split Clip at Current Time
                  </button>
                  {(vEdits.clips?.length || 0) > 0 && (
                    <div className="space-y-1 pt-1">
                      {vEdits.clips!.map((c, idx) => (
                        <div key={c.id} className="flex items-center justify-between text-[10px] bg-black/35 px-2 py-1 rounded">
                          <span>
                            {idx + 1}. {c.label} ({c.startSec}s–{c.endSec}s)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              commit((p) => ({
                                ...p,
                                meta: {
                                  ...p.meta,
                                  videoEdits: { ...vEdits, clips: vEdits.clips!.filter((x) => x.id !== c.id) },
                                },
                              }))
                            }
                            className="text-rose-400"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Speed & Reverse */}
                <div className="space-y-2">
                  <p className="font-bold text-[11px] text-white/80">Speed &amp; Reverse</p>
                  <div className="flex gap-1.5">
                    {[0.5, 0.75, 1, 1.5, 2].map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() =>
                          commit((p) => ({ ...p, meta: { ...p.meta, videoEdits: { ...vEdits, speed: sp } } }))
                        }
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold ${
                          vEdits.speed === sp ? 'bg-purple-600' : 'bg-white/10'
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center justify-between bg-white/5 px-3 py-2 rounded-xl cursor-pointer">
                    <span className="text-[11px]">Reverse Playback Preview <span className="text-white/45">(Exp.)</span></span>
                    <input
                      type="checkbox"
                      checked={vEdits.reversePreview}
                      onChange={(e) =>
                        commit((p) => ({
                          ...p,
                          meta: { ...p.meta, videoEdits: { ...vEdits, reversePreview: e.target.checked } },
                        }))
                      }
                      className="accent-purple-500"
                    />
                  </label>
                </div>

                {/* Volume & Audio Replacement */}
                <div className="space-y-2 rounded-xl bg-white/5 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[11px]">Original Audio</span>
                    <button
                      type="button"
                      onClick={() =>
                        commit((p) => ({
                          ...p,
                          meta: { ...p.meta, videoEdits: { ...vEdits, muteOriginal: !vEdits.muteOriginal } },
                        }))
                      }
                      className="px-2 py-1 rounded-lg bg-white/10 inline-flex items-center gap-1 text-[10px]"
                    >
                      {vEdits.muteOriginal ? <VolumeX className="w-3 h-3 text-rose-400" /> : <Volume2 className="w-3 h-3 text-emerald-400" />}
                      {vEdits.muteOriginal ? 'Muted (Replace w/ Music)' : 'On'}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={vEdits.volume}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        meta: { ...p.meta, videoEdits: { ...vEdits, volume: Number(e.target.value) } },
                      }))
                    }
                    className="w-full accent-purple-500"
                  />
                </div>

                {/* Transitions & Crop */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-[10px] text-white/60 mb-1">Transition</p>
                    <select
                      value={vEdits.transition}
                      onChange={(e) =>
                        commit((p) => ({
                          ...p,
                          meta: { ...p.meta, videoEdits: { ...vEdits, transition: e.target.value as typeof vEdits.transition } },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 text-xs"
                    >
                      <option value="cut" className="bg-zinc-900">Cut</option>
                      <option value="fade" className="bg-zinc-900">Fade</option>
                      <option value="slide" className="bg-zinc-900">Slide</option>
                      <option value="zoom" className="bg-zinc-900">Zoom</option>
                    </select>
                  </div>
                  <div>
                    <p className="text-[10px] text-white/60 mb-1">Crop / Aspect</p>
                    <select
                      value={vEdits.cropMode}
                      onChange={(e) =>
                        commit((p) => ({
                          ...p,
                          meta: { ...p.meta, videoEdits: { ...vEdits, cropMode: e.target.value as typeof vEdits.cropMode } },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 text-xs"
                    >
                      <option value="cover" className="bg-zinc-900">9:16 Fill</option>
                      <option value="contain" className="bg-zinc-900">Fit Original</option>
                      <option value="portrait45" className="bg-zinc-900">4:5 Portrait</option>
                      <option value="square" className="bg-zinc-900">1:1 Square</option>
                      <option value="wide169" className="bg-zinc-900">16:9 Cinema</option>
                    </select>
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-[10px] text-white/60">Scale / Zoom: {vEdits.zoom.toFixed(2)}×</span>
                  <input
                    type="range"
                    min={1}
                    max={2}
                    step={0.05}
                    value={vEdits.zoom}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        meta: { ...p.meta, videoEdits: { ...vEdits, zoom: Number(e.target.value) } },
                      }))
                    }
                    className="w-full accent-orange-500"
                  />
                </label>

                {/* Timed Subtitle Builder */}
                <div className="space-y-1.5 rounded-xl bg-white/5 p-3">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-[11px]">Timed Subtitles</p>
                    <button
                      type="button"
                      onClick={startSubtitleDictation}
                      className="px-2 py-0.5 rounded bg-purple-600/40 text-[10px] font-semibold inline-flex items-center gap-1"
                    >
                      <Mic className="w-3 h-3" /> {dictating ? 'Listening...' : 'Dictate'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={subCueText}
                    onChange={(e) => setSubCueText(e.target.value)}
                    placeholder="Subtitle line..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={subCueFrom}
                      onChange={(e) => setSubCueFrom(Number(e.target.value))}
                      className="w-16 px-2 py-1 rounded bg-black/40 border border-white/15 text-[11px]"
                    />
                    <span className="text-white/50">to</span>
                    <input
                      type="number"
                      min={1}
                      value={subCueTo}
                      onChange={(e) => setSubCueTo(Number(e.target.value))}
                      className="w-16 px-2 py-1 rounded bg-black/40 border border-white/15 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!subCueText.trim()) return;
                        commit((p) => ({
                          ...p,
                          meta: {
                            ...p.meta,
                            subtitles: [
                              ...p.meta.subtitles,
                              { id: makeId('sub'), fromSec: subCueFrom, toSec: Math.max(subCueFrom + 1, subCueTo), text: subCueText.trim() },
                            ],
                          },
                        }));
                        setSubCueText('');
                      }}
                      className="flex-1 py-1 rounded-lg nexora-gradient text-[11px] font-bold"
                    >
                      Add Cue
                    </button>
                  </div>
                </div>

                {/* Merge extra video clip */}
                <label className="block w-full py-2 rounded-xl border border-dashed border-white/25 text-center text-[11px] font-semibold cursor-pointer hover:bg-white/5">
                  <Film className="w-3.5 h-3.5 inline mr-1" /> Add Clip to Merge Sequence
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = URL.createObjectURL(f);
                      const nextItem: LocalMediaItem = {
                        id: makeId('vid'),
                        name: f.name,
                        kind: 'video',
                        url,
                        file: f,
                        mimeType: f.type,
                        sizeBytes: f.size,
                        album: 'Videos',
                        createdAtMs: Date.now(),
                      };
                      commit((p) => ({ ...p, extraItems: [...p.extraItems, nextItem] }));
                      showToast('Added clip to Story sequence!', 'success');
                    }}
                  />
                </label>
                <p className="text-[10px] text-white/45">
                  Edits are saved non-destructively in real time. Server-side FFmpeg re-encoding is required for single-file baked video export.
                </p>
              </div>
            )}

            {/* AI STORY STUDIO */}
            {activeTool === 'ai' && (
              <div className="space-y-3">
                <textarea
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value.slice(0, 400))}
                  placeholder="Describe your story moment, mood, or paste text to translate..."
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs resize-none focus:outline-none focus:border-purple-400"
                />

                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    ['story_maker', 'AI Story Maker'],
                    ['caption', 'AI Captions'],
                    ['hashtags', 'AI Hashtags'],
                    ['subtitles', 'Auto Subtitles'],
                    ['layout', 'Layout Ideas'],
                    ['text_design', 'AI Text Design'],
                    ['director', 'AI Director'],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      disabled={aiBusy}
                      onClick={() => void runAiTask(id as Parameters<typeof runAiTask>[0])}
                      className="py-2 px-2.5 rounded-xl bg-white/8 hover:bg-purple-600/35 border border-white/12 text-[11px] font-semibold text-left transition-colors disabled:opacity-50"
                    >
                      ✦ {label}
                    </button>
                  ))}
                  <div className="flex gap-1">
                    <select
                      value={aiLang}
                      onChange={(e) => setAiLang(e.target.value)}
                      className="flex-1 min-w-0 px-1.5 py-1 rounded-xl bg-white/10 text-[10px]"
                    >
                      {TARGET_LANGS.map((l) => (
                        <option key={l} value={l} className="bg-zinc-900">
                          {l}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={aiBusy}
                      onClick={() => void runAiTask('translate')}
                      className="px-2 rounded-xl bg-purple-600 text-[10px] font-bold"
                      title="Translate caption"
                    >
                      <Languages className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {aiBusy && (
                  <button
                    type="button"
                    onClick={() => aiAbortRef.current?.abort()}
                    className="w-full py-2 rounded-xl bg-rose-600/25 border border-rose-400/40 text-rose-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Square className="w-3 h-3 fill-current" /> Stop Generation
                  </button>
                )}

                {aiError && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 p-2.5 text-[11px] text-rose-200">
                    {aiError}
                  </div>
                )}

                {aiOutput && (
                  <div className="rounded-2xl bg-black/45 border border-purple-400/30 p-3 space-y-2">
                    {aiProviderMeta && (
                      <p className="text-[9px] font-mono text-purple-300">{aiProviderMeta}</p>
                    )}
                    <p className="text-xs text-white/90 whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto">
                      {aiOutput}
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const first = aiOutput.split('\n').find((l) => l.trim())?.replace(/^[\d.*#\-\s]+/, '').trim() || aiOutput.slice(0, 120);
                          commit((p) => ({
                            ...p,
                            caption: first.slice(0, 400),
                            meta: {
                              ...p.meta,
                              textLayers: [
                                ...p.meta.textLayers,
                                {
                                  id: makeId('txt'),
                                  text: first.slice(0, 140),
                                  x: 50,
                                  y: 35,
                                  scale: 1,
                                  rotate: 0,
                                  styleId: 'modern',
                                  color: '#FFFFFF',
                                  bgColor: 'rgba(0,0,0,0.45)',
                                  align: 'center',
                                  animation: 'pop',
                                },
                              ],
                            },
                          }));
                          showToast('Applied AI text onto your Story!', 'success');
                        }}
                        className="flex-1 py-1.5 rounded-lg nexora-gradient text-[11px] font-bold"
                      >
                        Apply to Story
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setState((p) => ({ ...p, caption: aiOutput.slice(0, 400) }));
                          showToast('Saved to Story caption.', 'success');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white/10 text-[11px] font-semibold"
                      >
                        Set Caption
                      </button>
                    </div>
                  </div>
                )}

                {/* Real Client-Side Canvas Photo Lab */}
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-2">
                  <p className="text-[11px] font-bold text-white/85">
                    Photo Enhancement &amp; Backdrop Tools <span className="text-[9px] text-white/50">(Client Canvas)</span>
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={canvasBusy || state.kind !== 'photo'}
                      onClick={() => void runCanvasTool('enhance')}
                      className="py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-semibold disabled:opacity-40"
                    >
                      Auto Enhance
                    </button>
                    <button
                      type="button"
                      disabled={canvasBusy || state.kind !== 'photo'}
                      onClick={() => void runCanvasTool('green_screen')}
                      className="py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 text-[11px] font-semibold disabled:opacity-40"
                    >
                      Green Screen Key
                    </button>
                    <button
                      type="button"
                      disabled={canvasBusy || state.kind !== 'photo'}
                      onClick={() => void runCanvasTool('remove_bg')}
                      className="py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-semibold disabled:opacity-40"
                    >
                      Remove Backdrop
                    </button>
                    <button
                      type="button"
                      disabled={canvasBusy || state.kind !== 'photo'}
                      onClick={() => void runCanvasTool('replace_bg')}
                      className="py-2 rounded-xl bg-purple-600/30 hover:bg-purple-600/45 text-[11px] font-semibold disabled:opacity-40"
                    >
                      Replace Backdrop
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-[10px]">
                    <span className="text-white/60">Tolerance: {bgTolerance}</span>
                    <input
                      type="range"
                      min={20}
                      max={110}
                      value={bgTolerance}
                      onChange={(e) => setBgTolerance(Number(e.target.value))}
                      className="flex-1 accent-purple-500"
                    />
                    <input
                      type="color"
                      value={bgReplaceColor}
                      onChange={(e) => setBgReplaceColor(e.target.value)}
                      className="w-6 h-6 rounded bg-transparent border-0"
                    />
                  </div>
                </div>

                {/* Voiceover (Web Speech API) */}
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-2">
                  <p className="text-[11px] font-bold">
                    AI Voiceover Preview <span className="text-[9px] text-amber-300">(Browser Speech API)</span>
                  </p>
                  <input
                    type="text"
                    value={state.meta.voiceoverText || ''}
                    onChange={(e) =>
                      setState((p) => ({ ...p, meta: { ...p.meta, voiceoverText: e.target.value.slice(0, 220) } }))
                    }
                    placeholder="Line to speak aloud..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-white/60">{voiceRate.toFixed(1)}×</span>
                    <input
                      type="range"
                      min={0.7}
                      max={1.5}
                      step={0.1}
                      value={voiceRate}
                      onChange={(e) => setVoiceRate(Number(e.target.value))}
                      className="flex-1 accent-pink-500"
                    />
                    <button
                      type="button"
                      onClick={speakVoiceover}
                      className="px-3 py-1.5 rounded-lg nexora-gradient text-[11px] font-bold"
                    >
                      Speak
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* NEXT-GEN 2040 LAB */}
            {activeTool === 'future' && (
              <div className="space-y-3 text-xs">
                <label className="flex items-center justify-between p-3 rounded-2xl bg-white/6 border border-white/10 cursor-pointer">
                  <div>
                    <p className="font-bold">Living Photo Story</p>
                    <p className="text-[10px] text-white/55">Cinematic Ken Burns depth motion loop</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(state.meta.livingPhoto)}
                    onChange={(e) =>
                      commit((p) => ({ ...p, meta: { ...p.meta, livingPhoto: e.target.checked } }))
                    }
                    className="accent-purple-500"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-2xl bg-white/6 border border-white/10 cursor-pointer">
                  <div>
                    <p className="font-bold">
                      3D Story Experience <span className="text-[9px] text-amber-300 font-semibold">Experimental</span>
                    </p>
                    <p className="text-[10px] text-white/55">Interactive perspective tilt on hover / pointer</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(state.meta.is3DStory)}
                    onChange={(e) =>
                      commit((p) => ({ ...p, meta: { ...p.meta, is3DStory: e.target.checked } }))
                    }
                    className="accent-purple-500"
                  />
                </label>

                {/* Duo Story Sync / Watch Together Room */}
                <div className="p-3 rounded-2xl bg-white/6 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-bold inline-flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5 text-pink-400" /> Duo Story Sync / Watch Together
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const room = state.meta.liveSyncRoomId ? '' : `story_sync_${Date.now().toString(36)}`;
                        commit((p) => ({ ...p, meta: { ...p.meta, liveSyncRoomId: room } }));
                        showToast(room ? 'Live WebSocket sync room attached!' : 'Sync room removed.', 'success');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                        state.meta.liveSyncRoomId ? 'bg-rose-500/30 text-rose-200' : 'nexora-gradient'
                      }`}
                    >
                      {state.meta.liveSyncRoomId ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                  <p className="text-[10px] text-white/55">
                    {state.meta.liveSyncRoomId
                      ? `Room active: ${state.meta.liveSyncRoomId} — viewers can react together in real time via WebSocket.`
                      : 'Attach a live WebSocket room so friends can watch & cheer this Story together.'}
                  </p>
                </div>

                {/* Interactive Story Chapters */}
                <div className="p-3 rounded-2xl bg-white/6 border border-white/10 space-y-2">
                  <p className="font-bold">Interactive Story Chapters</p>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={chapterTitle}
                      onChange={(e) => setChapterTitle(e.target.value.slice(0, 32))}
                      placeholder="Chapter title..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!chapterTitle.trim()) return;
                        commit((p) => ({
                          ...p,
                          meta: {
                            ...p.meta,
                            chapters: [
                              ...(p.meta.chapters || []),
                              { id: makeId('ch'), title: chapterTitle.trim(), atSec: Math.floor(videoTime), note: chapterNote.trim() },
                            ],
                          },
                        }));
                        setChapterTitle('');
                        setChapterNote('');
                      }}
                      className="px-3 py-1.5 rounded-lg nexora-gradient text-[11px] font-bold"
                    >
                      Add
                    </button>
                  </div>
                  <input
                    type="text"
                    value={chapterNote}
                    onChange={(e) => setChapterNote(e.target.value.slice(0, 120))}
                    placeholder="Optional chapter note shown when tapped..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px]"
                  />
                  {(state.meta.chapters?.length || 0) > 0 && (
                    <div className="space-y-1">
                      {state.meta.chapters!.map((ch, idx) => (
                        <div key={ch.id} className="flex items-center justify-between bg-black/35 px-2.5 py-1.5 rounded-lg text-[11px]">
                          <span>
                            Ch.{idx + 1}: <strong>{ch.title}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              commit((p) => ({
                                ...p,
                                meta: { ...p.meta, chapters: (p.meta.chapters || []).filter((x) => x.id !== ch.id) },
                              }))
                            }
                            className="text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Saved Multi-Language Captions */}
                {Object.keys(state.meta.translations).length > 0 && (
                  <div className="p-3 rounded-2xl bg-purple-600/15 border border-purple-400/30 space-y-1.5">
                    <p className="font-bold text-[11px]">Multi-Language Captions Attached</p>
                    {Object.entries(state.meta.translations).map(([lang, txt]) => (
                      <div key={lang} className="text-[11px] bg-black/30 rounded-lg px-2.5 py-1.5">
                        <span className="text-purple-300 font-bold">{lang}:</span> {txt}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
