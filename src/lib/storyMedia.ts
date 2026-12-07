import { auth } from './firebase';
import { ApiClientError } from './api';
import type { MusicTrack } from '../types';

export type CameraModeId =
  | 'create'
  | 'photo'
  | 'video'
  | 'boomerang'
  | 'hands_free'
  | 'multi_capture'
  | 'layout'
  | 'green_screen'
  | 'slow_motion'
  | 'time_lapse'
  | 'dual_camera';

export type BottomCaptureTab = 'POST' | 'STORY' | 'REELS' | 'LIVE';

export type StoryStickerKind =
  | 'poll'
  | 'quiz'
  | 'question'
  | 'slider'
  | 'countdown'
  | 'mention'
  | 'location'
  | 'hashtag'
  | 'link'
  | 'add_yours'
  | 'creator_link'
  | 'reaction'
  | 'choose_path'
  | 'gif_badge';

export interface StoryTextLayer {
  id: string;
  text: string;
  x: number; // 0..100 %
  y: number; // 0..100 %
  scale: number;
  rotate: number;
  styleId: string;
  color: string;
  bgColor: string;
  align: 'left' | 'center' | 'right';
  animation: string;
  showFromSec?: number;
  showToSec?: number;
}

export interface StorySticker {
  id: string;
  kind: StoryStickerKind;
  x: number; // 0..100 %
  y: number; // 0..100 %
  scale: number;
  title: string;
  options?: string[];
  correctIndex?: number;
  emoji?: string;
  targetIso?: string;
  url?: string;
  handle?: string;
  theme?: string;
}

export interface StoryDrawStroke {
  id: string;
  tool: 'pen' | 'neon' | 'highlighter' | 'eraser';
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>; // normalized 0..1
}

export interface StorySubtitleCue {
  id: string;
  fromSec: number;
  toSec: number;
  text: string;
}

export interface StoryVideoClip {
  id: string;
  label: string;
  url: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  transition: 'cut' | 'fade' | 'slide' | 'zoom';
}

export interface StoryVideoEdits {
  trimStart: number;
  trimEnd: number;
  speed: number;
  reversePreview: boolean;
  volume: number; // 0..1
  muteOriginal: boolean;
  cropMode: 'cover' | 'contain' | 'square' | 'portrait45' | 'wide169';
  zoom: number;
  transition: 'cut' | 'fade' | 'slide' | 'zoom';
  clips?: StoryVideoClip[];
}

export interface StoryMusicClip {
  startSec: number;
  endSec: number;
  volume: number; // 0..1
  showLyricsCard: boolean;
  lyricsText?: string;
  useOriginalAudio?: boolean;
}

export interface StoryChapter {
  id: string;
  title: string;
  atSec: number;
  note: string;
}

export interface StoryStudioMeta {
  version: 2040;
  captureMode?: CameraModeId;
  filterId: string;
  effectId: string;
  frameId: string;
  animationId: string;
  templateId?: string;
  textLayers: StoryTextLayer[];
  stickers: StorySticker[];
  drawStrokes: StoryDrawStroke[];
  subtitles: StorySubtitleCue[];
  translations: Record<string, string>; // lang code -> translated caption
  musicClip?: StoryMusicClip;
  videoEdits?: StoryVideoEdits;
  chapters?: StoryChapter[];
  livingPhoto?: boolean;
  is3DStory?: boolean;
  boomerangLoop?: boolean;
  voiceoverText?: string;
  voiceoverLang?: string;
  remixOfStoryId?: string;
  remixOfAuthorName?: string;
  addYoursPrompt?: string;
  liveSyncRoomId?: string;
  extraMediaUrls?: string[]; // multi-capture carousel slides
}

export interface LocalMediaItem {
  id: string;
  name: string;
  kind: 'photo' | 'video';
  url: string; // blob: or /uploads/...
  file?: File;
  mimeType: string;
  sizeBytes: number;
  durationSec?: number;
  album: 'Camera' | 'Photos' | 'Videos' | 'Collage' | 'Cloud';
  createdAtMs: number;
}

export interface StorySettingsPayload {
  defaultPrivacy: 'public' | 'friends' | 'close_friends' | 'custom';
  closeFriendUids: string[];
  hiddenFromUids: string[];
  allowReshareDefault: boolean;
  allowRemixDefault: boolean;
  autoArchive: boolean;
  autoCompress: boolean;
}

export const DEFAULT_STORY_SETTINGS: StorySettingsPayload = {
  defaultPrivacy: 'friends',
  closeFriendUids: [],
  hiddenFromUids: [],
  allowReshareDefault: true,
  allowRemixDefault: true,
  autoArchive: true,
  autoCompress: true,
};

export const DEFAULT_STORY_META: StoryStudioMeta = {
  version: 2040,
  filterId: 'none',
  effectId: 'none',
  frameId: 'none',
  animationId: 'none',
  textLayers: [],
  stickers: [],
  drawStrokes: [],
  subtitles: [],
  translations: {},
  musicClip: {
    startSec: 0,
    endSec: 15,
    volume: 0.85,
    showLyricsCard: false,
    lyricsText: '',
    useOriginalAudio: true,
  },
  videoEdits: {
    trimStart: 0,
    trimEnd: 15,
    speed: 1,
    reversePreview: false,
    volume: 1,
    muteOriginal: false,
    cropMode: 'cover',
    zoom: 1,
    transition: 'cut',
  },
  chapters: [],
  livingPhoto: false,
  is3DStory: false,
  boomerangLoop: false,
};

export function parseStoryMeta(json?: string): StoryStudioMeta | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Partial<StoryStudioMeta>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      ...DEFAULT_STORY_META,
      ...parsed,
      textLayers: Array.isArray(parsed.textLayers) ? parsed.textLayers : [],
      stickers: Array.isArray(parsed.stickers) ? parsed.stickers : [],
      drawStrokes: Array.isArray(parsed.drawStrokes) ? parsed.drawStrokes : [],
      subtitles: Array.isArray(parsed.subtitles) ? parsed.subtitles : [],
      translations:
        parsed.translations && typeof parsed.translations === 'object' ? parsed.translations : {},
      chapters: Array.isArray(parsed.chapters) ? parsed.chapters : [],
    };
  } catch {
    return null;
  }
}

export const STORY_BACKGROUNDS: Array<{ id: string; label: string; css: string }> = [
  { id: 'nexora', label: 'NEXORA', css: 'linear-gradient(135deg, #7C3AED 0%, #EC4899 52%, #F97316 100%)' },
  { id: 'nebula', label: 'Nebula', css: 'linear-gradient(160deg, #1E1B4B 0%, #6D28D9 55%, #DB2777 100%)' },
  { id: 'sunset', label: 'Sunset', css: 'linear-gradient(135deg, #BE185D 0%, #F43F5E 48%, #FB923C 100%)' },
  { id: 'midnight', label: 'Midnight', css: 'linear-gradient(160deg, #090A14 0%, #1E1B4B 60%, #312E81 100%)' },
  { id: 'aurora', label: 'Aurora', css: 'linear-gradient(135deg, #0F172A 0%, #0EA5E9 45%, #8B5CF6 100%)' },
  { id: 'peach', label: 'Solar Peach', css: 'linear-gradient(135deg, #F97316 0%, #F472B6 55%, #FDE68A 100%)' },
  { id: 'emerald', label: 'Emerald', css: 'linear-gradient(135deg, #064E3B 0%, #059669 52%, #14B8A6 100%)' },
  { id: 'cyber', label: 'Cyber', css: 'linear-gradient(145deg, #09090B 0%, #3B0764 55%, #0284C7 100%)' },
  { id: 'minimal-dark', label: 'Obsidian', css: 'linear-gradient(180deg, #11131C 0%, #090A10 100%)' },
  { id: 'minimal-cream', label: 'Warm Paper', css: 'linear-gradient(180deg, #FFF7ED 0%, #FCE7F3 100%)' },
];

export const STORY_FILTERS: Array<{ id: string; label: string; css: string; dot: string }> = [
  { id: 'none', label: 'Original', css: 'none', dot: '#E4E4E7' },
  { id: 'nexora-pop', label: 'Nexora', css: 'saturate(1.38) contrast(1.08) brightness(1.03)', dot: '#A855F7' },
  { id: 'golden', label: 'Golden', css: 'sepia(0.28) saturate(1.32) brightness(1.05)', dot: '#F59E0B' },
  { id: 'paris', label: 'Soft Glow', css: 'brightness(1.09) contrast(0.92) saturate(1.08)', dot: '#F9A8D4' },
  { id: 'tokyo', label: 'Tokyo', css: 'contrast(1.18) saturate(1.22) hue-rotate(-10deg)', dot: '#EC4899' },
  { id: 'oslo', label: 'Nordic', css: 'brightness(1.05) contrast(1.04) saturate(0.82) hue-rotate(8deg)', dot: '#60A5FA' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.55) contrast(1.1)', dot: '#F97316' },
  { id: 'cinema', label: 'Cinema', css: 'contrast(1.22) saturate(0.9) sepia(0.14) brightness(0.96)', dot: '#14B8A6' },
  { id: 'fade', label: 'Film Fade', css: 'contrast(0.86) brightness(1.1) saturate(0.82)', dot: '#A1A1AA' },
  { id: 'mono', label: 'Noir', css: 'grayscale(1) contrast(1.24)', dot: '#27272A' },
  { id: 'retro90', label: 'Retro 90s', css: 'sepia(0.38) contrast(1.06) hue-rotate(-14deg)', dot: '#FB7185' },
  { id: 'cyberpunk', label: 'Cyber', css: 'saturate(1.5) contrast(1.18) hue-rotate(28deg)', dot: '#38BDF8' },
  { id: 'matchday', label: 'Stadium', css: 'contrast(1.16) saturate(1.32) brightness(1.02)', dot: '#22C55E' },
  { id: 'dreamy', label: 'Dream', css: 'brightness(1.12) saturate(1.18) blur(0.35px)', dot: '#C084FC' },
];

export const STORY_EFFECTS: Array<{ id: string; label: string; icon: string; badge?: string }> = [
  { id: 'none', label: 'None', icon: '○' },
  { id: 'aurora', label: 'Aurora', icon: '✦' },
  { id: 'vhs', label: 'VHS Lab', icon: '▤' },
  { id: 'vignette', label: 'Cinema Vignette', icon: '◉' },
  { id: 'lightleak', label: 'Light Leak', icon: '☀' },
  { id: 'prism', label: 'Prism Glow', icon: '◈', badge: 'Lab' },
  { id: 'sparkles', label: 'Starlight', icon: '✧' },
  { id: 'sunset_wash', label: 'Coral Wash', icon: '◐' },
  { id: 'neon_edge', label: 'Neon Rim', icon: '⬡', badge: 'Lab' },
  { id: 'rain_glass', label: 'Mist Depth', icon: '◌', badge: 'Lab' },
];

export const STORY_FRAMES: Array<{ id: string; label: string; className: string }> = [
  { id: 'none', label: 'None', className: '' },
  { id: 'polaroid', label: 'Polaroid', className: 'border-[12px] border-b-[44px] border-white shadow-2xl' },
  { id: 'neon', label: 'Neon Glow', className: 'ring-4 ring-inset ring-pink-500 shadow-[inset_0_0_28px_rgba(236,72,153,0.7)]' },
  { id: 'nexora', label: 'NEXORA', className: 'p-2 bg-gradient-to-tr from-purple-600 via-pink-500 to-orange-500' },
  { id: 'film', label: '35mm Film', className: 'border-y-[26px] border-x-[6px] border-black' },
  { id: 'glass', label: 'Frosted', className: 'ring-[10px] ring-inset ring-white/25' },
  { id: 'gold', label: 'Championship', className: 'ring-4 ring-inset ring-amber-400/90' },
  { id: 'minimal', label: 'Hairline', className: 'ring-2 ring-inset ring-white/80' },
  { id: 'arcade', label: 'Retro CRT', className: 'ring-[6px] ring-inset ring-cyan-400/70' },
  { id: 'editorial', label: 'Magazine', className: 'border-[8px] border-white/95' },
  { id: 'shadow', label: 'Deep Frame', className: 'shadow-[inset_0_0_64px_rgba(0,0,0,0.85)]' },
  { id: 'cyber', label: '2040 HUD', className: 'ring-2 ring-inset ring-purple-400/80' },
];

export const STORY_ANIMATIONS: Array<{ id: string; label: string; className: string }> = [
  { id: 'none', label: 'Static', className: '' },
  { id: 'ken-burns', label: 'Living Zoom', className: 'story-anim-ken-burns' },
  { id: 'pop', label: 'Pop In', className: 'story-anim-pop' },
  { id: 'float', label: 'Float', className: 'story-anim-float' },
  { id: 'pulse', label: 'Pulse', className: 'story-anim-pulse' },
  { id: 'glitch', label: 'Glitch', className: 'story-anim-glitch' },
  { id: 'spin-in', label: 'Tilt In', className: 'story-anim-spin-in' },
  { id: 'zoom', label: 'Fast Drift', className: 'story-anim-zoom' },
];

export const TEXT_STYLES: Array<{ id: string; label: string; className: string }> = [
  { id: 'modern', label: 'Modern', className: 'font-display font-extrabold tracking-tight' },
  { id: 'classic', label: 'Classic', className: 'font-serif font-bold tracking-normal' },
  { id: 'neon', label: 'Neon', className: 'font-display font-extrabold tracking-wide drop-shadow-[0_0_12px_rgba(236,72,153,0.95)]' },
  { id: 'typewriter', label: 'Mono', className: 'font-mono font-semibold tracking-tight' },
  { id: 'strong', label: 'Headline', className: 'font-display font-black uppercase tracking-wider' },
  { id: 'editorial', label: 'Editorial', className: 'font-serif italic font-semibold' },
  { id: 'minimal', label: 'Clean', className: 'font-sans font-medium tracking-wide' },
  { id: 'future', label: '2040', className: 'font-display font-bold uppercase tracking-[0.2em]' },
];

export const STORY_TEMPLATES: Array<{
  id: string;
  label: string;
  tag: string;
  bgCss: string;
  filterId: string;
  effectId: string;
  frameId: string;
  animationId: string;
  text: string;
  textStyleId: string;
  sticker?: Omit<StorySticker, 'id'>;
}> = [
  {
    id: 'daily-vibe',
    label: 'Daily Vibe',
    tag: 'Lifestyle',
    bgCss: STORY_BACKGROUNDS[0].css,
    filterId: 'nexora-pop',
    effectId: 'sparkles',
    frameId: 'glass',
    animationId: 'pop',
    text: 'Today’s vibe ✨',
    textStyleId: 'modern',
    sticker: { kind: 'slider', x: 50, y: 74, scale: 1, title: 'Rate this mood', emoji: '🔥' },
  },
  {
    id: 'matchday',
    label: 'Matchday',
    tag: 'Sports',
    bgCss: STORY_BACKGROUNDS[7].css,
    filterId: 'matchday',
    effectId: 'vignette',
    frameId: 'gold',
    animationId: 'ken-burns',
    text: 'MATCHDAY LIVE ⚽',
    textStyleId: 'strong',
    sticker: { kind: 'poll', x: 50, y: 72, scale: 1, title: 'Who wins tonight?', options: ['Home Win', 'Away Win'] },
  },
  {
    id: 'ama',
    label: 'Ask Me',
    tag: 'Social',
    bgCss: STORY_BACKGROUNDS[1].css,
    filterId: 'paris',
    effectId: 'aurora',
    frameId: 'minimal',
    animationId: 'float',
    text: 'Drop your questions below',
    textStyleId: 'editorial',
    sticker: { kind: 'question', x: 50, y: 66, scale: 1, title: 'Ask me anything...' },
  },
  {
    id: 'polaroid-drop',
    label: 'Memory Drop',
    tag: 'Photo',
    bgCss: STORY_BACKGROUNDS[8].css,
    filterId: 'fade',
    effectId: 'lightleak',
    frameId: 'polaroid',
    animationId: 'pop',
    text: 'Captured moment',
    textStyleId: 'typewriter',
  },
  {
    id: 'countdown-launch',
    label: 'Countdown',
    tag: 'Event',
    bgCss: STORY_BACKGROUNDS[2].css,
    filterId: 'vivid',
    effectId: 'neon_edge',
    frameId: 'neon',
    animationId: 'pulse',
    text: 'SOMETHING BIG DROPS SOON',
    textStyleId: 'future',
    sticker: {
      kind: 'countdown',
      x: 50,
      y: 68,
      scale: 1,
      title: 'Launch Timer',
      targetIso: new Date(Date.now() + 48 * 3600 * 1000).toISOString().slice(0, 16),
    },
  },
  {
    id: 'quiz-night',
    label: 'Trivia Quiz',
    tag: 'Fun',
    bgCss: STORY_BACKGROUNDS[4].css,
    filterId: 'tokyo',
    effectId: 'sparkles',
    frameId: 'cyber',
    animationId: 'pop',
    text: 'How well do you know me?',
    textStyleId: 'modern',
    sticker: {
      kind: 'quiz',
      x: 50,
      y: 68,
      scale: 1,
      title: 'My favorite city?',
      options: ['Kathmandu', 'Tokyo', 'London', 'Barcelona'],
      correctIndex: 0,
    },
  },
  {
    id: 'add-yours-chain',
    label: 'Add Yours',
    tag: 'Trend',
    bgCss: STORY_BACKGROUNDS[5].css,
    filterId: 'golden',
    effectId: 'sunset_wash',
    frameId: 'editorial',
    animationId: 'float',
    text: 'Show your view right now',
    textStyleId: 'classic',
    sticker: { kind: 'add_yours', x: 50, y: 72, scale: 1, title: 'Your view right now 🌍' },
  },
  {
    id: 'retro-cinema',
    label: '35mm Reel',
    tag: 'Film',
    bgCss: STORY_BACKGROUNDS[3].css,
    filterId: 'cinema',
    effectId: 'vhs',
    frameId: 'film',
    animationId: 'ken-burns',
    text: 'SCENE 01 — ARCHIVE',
    textStyleId: 'typewriter',
  },
  {
    id: 'choose-story',
    label: 'Choose Path',
    tag: '2040',
    bgCss: STORY_BACKGROUNDS[7].css,
    filterId: 'cyberpunk',
    effectId: 'prism',
    frameId: 'cyber',
    animationId: 'glitch',
    text: 'YOU DECIDE WHAT HAPPENS NEXT',
    textStyleId: 'future',
    sticker: {
      kind: 'choose_path',
      x: 50,
      y: 72,
      scale: 1,
      title: 'Pick Chapter 2',
      options: ['Mountain Sunrise 🏔️', 'City Night Drive 🌃'],
    },
  },
  {
    id: 'minimal-quote',
    label: 'Quote Card',
    tag: 'Minimal',
    bgCss: STORY_BACKGROUNDS[9].css,
    filterId: 'none',
    effectId: 'none',
    frameId: 'minimal',
    animationId: 'pop',
    text: 'Create what you wish existed.',
    textStyleId: 'editorial',
  },
];

export const KINETIC_GIF_BADGES: Array<{ id: string; label: string; emoji: string; accent: string }> = [
  { id: 'fire', label: 'ON FIRE', emoji: '🔥', accent: 'from-orange-500 to-red-500' },
  { id: 'new', label: 'NEW DROP', emoji: '⚡', accent: 'from-purple-600 to-pink-500' },
  { id: 'vibe', label: 'GOOD VIBES', emoji: '✨', accent: 'from-fuchsia-500 to-amber-400' },
  { id: 'love', label: 'LOVE THIS', emoji: '💖', accent: 'from-pink-500 to-rose-500' },
  { id: 'goal', label: 'GOOOAL!', emoji: '⚽', accent: 'from-emerald-500 to-teal-400' },
  { id: 'music', label: 'SOUND ON', emoji: '🎧', accent: 'from-indigo-500 to-cyan-400' },
  { id: 'lol', label: 'SO REAL', emoji: '😂', accent: 'from-amber-400 to-orange-500' },
  { id: 'star', label: '2040 MODE', emoji: '🚀', accent: 'from-violet-600 to-sky-500' },
  { id: 'pov', label: 'POV:', emoji: '🎬', accent: 'from-zinc-900 to-zinc-700' },
  { id: 'live', label: 'RIGHT NOW', emoji: '📍', accent: 'from-rose-600 to-orange-500' },
  { id: 'champ', label: 'WINNER', emoji: '🏆', accent: 'from-yellow-400 to-amber-600' },
  { id: 'chill', label: 'CHILL', emoji: '🌙', accent: 'from-slate-800 to-indigo-700' },
];

export const COLLAGE_LAYOUTS: Array<{
  id: '2v' | '2h' | '3t' | '4g' | '6g';
  label: string;
  slots: number;
  rects: Array<[number, number, number, number]>; // normalized [x, y, w, h]
}> = [
  { id: '2v', label: '2 Split H', slots: 2, rects: [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] },
  { id: '2h', label: '2 Split V', slots: 2, rects: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] },
  { id: '3t', label: '3 Feature', slots: 3, rects: [[0, 0, 1, 0.56], [0, 0.56, 0.5, 0.44], [0.5, 0.56, 0.5, 0.44]] },
  { id: '4g', label: '4 Grid', slots: 4, rects: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  {
    id: '6g',
    label: '6 Grid',
    slots: 6,
    rects: [
      [0, 0, 0.5, 1 / 3], [0.5, 0, 0.5, 1 / 3],
      [0, 1 / 3, 0.5, 1 / 3], [0.5, 1 / 3, 0.5, 1 / 3],
      [0, 2 / 3, 0.5, 1 / 3], [0.5, 2 / 3, 0.5, 1 / 3],
    ],
  },
];

export function getFilterCss(filterId: string): string {
  return STORY_FILTERS.find((f) => f.id === filterId)?.css || 'none';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function makeId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for processing.'));
    img.src = src;
  });
}

/**
 * Android-friendly client-side JPEG image compression keeping high visual fidelity.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1440,
  quality = 0.84
): Promise<{ file: File; originalBytes: number; compressedBytes: number; width: number; height: number }> {
  const originalBytes = file.size;
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return { file, originalBytes, compressedBytes: originalBytes, width: 0, height: 0 };
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    let { naturalWidth: w, naturalHeight: h } = img;
    if (w > maxDimension || h > maxDimension) {
      const ratio = Math.min(maxDimension / w, maxDimension / h);
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file, originalBytes, compressedBytes: originalBytes, width: w, height: h };
    }
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    );
    if (!blob || blob.size >= originalBytes) {
      return { file, originalBytes, compressedBytes: originalBytes, width: w, height: h };
    }
    const safeName = (file.name || 'story.jpg').replace(/\.[^.]+$/, '') + '.jpg';
    const compressedFile = new File([blob], safeName, { type: 'image/jpeg' });
    return { file: compressedFile, originalBytes, compressedBytes: compressedFile.size, width: w, height: h };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Real Canvas multi-photo collage renderer (1080x1920 9:16 JPEG).
 */
export async function composeCollageFile(
  imageUrls: string[],
  layoutId: '2v' | '2h' | '3t' | '4g' | '6g',
  gapPx = 10,
  bgColor = '#090A14'
): Promise<File> {
  const layout = COLLAGE_LAYOUTS.find((l) => l.id === layoutId) || COLLAGE_LAYOUTS[0];
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable on this device.');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < layout.rects.length; i++) {
    const src = imageUrls[i % imageUrls.length];
    if (!src) continue;
    const [rx, ry, rw, rh] = layout.rects[i];
    const x = rx * W + gapPx / 2;
    const y = ry * H + gapPx / 2;
    const w = rw * W - gapPx;
    const h = rh * H - gapPx;
    try {
      const img = await loadImage(src);
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 20);
      ctx.clip();
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      ctx.restore();
    } catch {
      ctx.fillStyle = '#18181B';
      ctx.fillRect(x, y, w, h);
    }
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88)
  );
  if (!blob) throw new Error('Could not generate collage image.');
  return new File([blob], `nexora_collage_${layoutId}.jpg`, { type: 'image/jpeg' });
}

/**
 * Client-side Canvas Green Screen / Backdrop Segmentation & Replacement.
 * Uses corner-sampled or chroma-green color distance with soft feathering.
 */
export async function processBackdropCanvas(
  sourceUrl: string,
  mode: 'green_screen' | 'remove_bg' | 'replace_bg' | 'enhance',
  replacementColor = '#3B0764',
  tolerance = 58
): Promise<File> {
  const img = await loadImage(sourceUrl);
  const maxDim = 1080;
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  if (w > maxDim || h > maxDim) {
    const r = Math.min(maxDim / w, maxDim / h);
    w = Math.round(w * r);
    h = Math.round(h * r);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  if (mode === 'enhance') {
    ctx.filter = 'contrast(1.12) saturate(1.22) brightness(1.05)';
    ctx.drawImage(img, 0, 0, w, h);
    ctx.filter = 'none';
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) throw new Error('Failed to enhance photo.');
    return new File([blob], 'nexora_enhanced.jpg', { type: 'image/jpeg' });
  }

  ctx.drawImage(img, 0, 0, w, h);
  const frame = ctx.getImageData(0, 0, w, h);
  const d = frame.data;

  // Determine target background color: pure chroma green for green_screen, or averaged top corners for remove/replace
  let tr = 40;
  let tg = 190;
  let tb = 60;
  if (mode !== 'green_screen') {
    const samples = [
      0,
      (w - 1) * 4,
      (Math.floor(h * 0.08) * w + 2) * 4,
      (Math.floor(h * 0.08) * w + (w - 3)) * 4,
    ];
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (const idx of samples) {
      sr += d[idx];
      sg += d[idx + 1];
      sb += d[idx + 2];
    }
    tr = sr / samples.length;
    tg = sg / samples.length;
    tb = sb / samples.length;
  }

  const tolSq = tolerance * tolerance * 3;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    if (mode === 'green_screen') {
      const greenDominance = g - Math.max(r, b);
      if (g > 90 && greenDominance > Math.max(12, 85 - tolerance)) {
        d[i + 3] = 0;
      }
    } else {
      const dr = r - tr;
      const dg = g - tg;
      const db = b - tb;
      const dist = dr * dr + dg * dg + db * db;
      if (dist < tolSq) {
        d[i + 3] = 0;
      } else if (dist < tolSq * 1.45) {
        const factor = (dist - tolSq) / (tolSq * 0.45);
        d[i + 3] = Math.round(d[i + 3] * factor);
      }
    }
  }

  ctx.putImageData(frame, 0, 0);

  if (mode === 'replace_bg' || mode === 'green_screen') {
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const octx = out.getContext('2d');
    if (octx) {
      const grad = octx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, replacementColor);
      grad.addColorStop(0.55, '#EC4899');
      grad.addColorStop(1, '#F97316');
      octx.fillStyle = grad;
      octx.fillRect(0, 0, w, h);
      octx.drawImage(canvas, 0, 0);
      const blob = await new Promise<Blob | null>((r) => out.toBlob(r, 'image/jpeg', 0.88));
      if (!blob) throw new Error('Failed to render replaced backdrop.');
      return new File([blob], 'nexora_backdrop.jpg', { type: 'image/jpeg' });
    }
  }

  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('Failed to export cutout PNG.');
  return new File([blob], 'nexora_cutout.png', { type: 'image/png' });
}

export interface UploadedMediaResult {
  url: string;
  mimeType: string;
  size: number;
  originalName: string;
}

/**
 * Real XHR multipart upload to /api/uploads with live 0..100% progress,
 * Firebase Bearer authentication, abort support, and strict JSON validation.
 */
export async function uploadMediaWithProgress(
  files: File[],
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<UploadedMediaResult[]> {
  const user = auth.currentUser;
  if (!user) {
    throw new ApiClientError('Please sign in before uploading media.', {
      status: 401,
      code: 'UNAUTHENTICATED',
      retryable: false,
    });
  }
  if (!navigator.onLine) {
    throw new ApiClientError('You appear to be offline. Reconnect to upload and retry.', {
      status: 0,
      code: 'OFFLINE',
      retryable: true,
    });
  }

  const token = await user.getIdToken();
  const form = new FormData();
  for (const file of files) {
    form.append('files', file);
  }

  return new Promise<UploadedMediaResult[]>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads', true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.timeout = 90000;

    const handleAbort = () => {
      xhr.abort();
      reject(new ApiClientError('Upload cancelled.', { status: 0, code: 'CANCELLED', retryable: true }));
    };

    if (signal) {
      if (signal.aborted) {
        handleAbort();
        return;
      }
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.max(1, Math.round((ev.loaded / ev.total) * 100)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', handleAbort);
      const raw = (xhr.responseText || '').trim();
      const ct = (xhr.getResponseHeader('content-type') || '').toLowerCase();
      if (ct.includes('text/html') || raw.toLowerCase().startsWith('<!doctype')) {
        reject(
          new ApiClientError(`Server returned HTML (HTTP ${xhr.status}) for /api/uploads.`, {
            status: xhr.status || 502,
            code: 'HTML_RESPONSE',
            retryable: true,
          })
        );
        return;
      }
      let parsed: { files?: UploadedMediaResult[]; error?: string } = {};
      try {
        parsed = raw ? (JSON.parse(raw) as { files?: UploadedMediaResult[]; error?: string }) : {};
      } catch {
        reject(
          new ApiClientError('Received malformed upload response. Please retry.', {
            status: xhr.status || 502,
            code: 'INVALID_JSON',
            retryable: true,
          })
        );
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(
          new ApiClientError(parsed.error || `Upload failed (HTTP ${xhr.status}).`, {
            status: xhr.status,
            code: `HTTP_${xhr.status}`,
            retryable: xhr.status >= 500 || xhr.status === 429,
          })
        );
        return;
      }
      onProgress?.(100);
      resolve(parsed.files || []);
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', handleAbort);
      reject(
        new ApiClientError('Network error during upload. Check your connection and retry.', {
          status: 0,
          code: 'NETWORK_ERROR',
          retryable: true,
        })
      );
    };

    xhr.ontimeout = () => {
      signal?.removeEventListener('abort', handleAbort);
      reject(
        new ApiClientError('Upload timed out. Try compressing your media or retrying.', {
          status: 504,
          code: 'TIMEOUT',
          retryable: true,
        })
      );
    };

    xhr.send(form);
  });
}

export function serializeMusicTrack(track: MusicTrack | null): MusicTrack | null {
  if (!track) return null;
  return {
    trackId: track.trackId,
    title: track.title.slice(0, 160),
    artist: track.artist.slice(0, 160),
    artworkUrl: (track.artworkUrl || '').slice(0, 500),
    previewUrl: (track.previewUrl || '').slice(0, 500),
    region: (track.region || 'global').slice(0, 40),
  };
}
