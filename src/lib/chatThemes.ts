import type { CSSProperties } from 'react';

export type ChatThemeId =
  | 'classic_minimal'
  | 'midnight_dark'
  | 'amoled_black'
  | 'glassmorphism'
  | 'gradient_dreams'
  | 'aurora_lights'
  | 'ocean_blue'
  | 'sunset_glow'
  | 'nature_green'
  | 'luxury_gold'
  | 'cyber_neon'
  | 'soft_pastel'
  | 'material_modern'
  | 'galaxy_space'
  | 'premium_elegant';

export type AccentColorId =
  | 'purple'
  | 'orange'
  | 'pink'
  | 'blue'
  | 'green'
  | 'red'
  | 'cyan'
  | 'gold'
  | 'teal'
  | 'white';

export interface ChatThemeConfig {
  id: ChatThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  previewGradient: string;
  shellClass: string;
  headerClass: string;
  headerTextClass: string;
  headerSubClass: string;
  canvasClass: string;
  patternStyle: CSSProperties;
  listClass: string;
  incomingBubbleClass: string;
  outgoingBubbleBaseClass: string;
  metaTextClass: string;
  fontClass: string;
  composerWrapClass: string;
  inputClass: string;
  sendButtonShapeClass: string;
  badgeClass: string;
}

export interface AccentColorConfig {
  id: AccentColorId;
  name: string;
  hex: string;
  swatchStyle: CSSProperties;
  outgoingGradientStyle: CSSProperties;
  outgoingTextClass: string;
  accentBgClass: string;
  accentTextClass: string;
  accentBorderClass: string;
  softTintClass: string;
}

const makePatternSvg = (svg: string, opacity = 1): CSSProperties => ({
  backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
  opacity,
});

export const CHAT_THEMES: Record<ChatThemeId, ChatThemeConfig> = {
  classic_minimal: {
    id: 'classic_minimal',
    name: 'Classic Minimal',
    subtitle: 'Crisp alabaster & clean Swiss typography',
    isDark: false,
    previewGradient: 'linear-gradient(135deg, #F8FAFC 0%, #E2E8F0 100%)',
    shellClass: 'bg-slate-50 dark:bg-[#10131C] text-zinc-900 dark:text-zinc-100',
    headerClass: 'bg-white/95 dark:bg-[#141824]/95 border-b border-zinc-200 dark:border-zinc-800 backdrop-blur-md',
    headerTextClass: 'text-zinc-900 dark:text-zinc-50 font-sans tracking-tight',
    headerSubClass: 'text-zinc-500 dark:text-zinc-400',
    canvasClass: 'bg-[#F8FAFC] dark:bg-[#0E1118]',
    patternStyle: {
      backgroundImage: 'radial-gradient(rgba(100,116,139,0.16) 1px, transparent 1px)',
      backgroundSize: '20px 20px',
    },
    listClass: 'space-y-2.5',
    incomingBubbleClass:
      'bg-white dark:bg-[#1A1F2E] text-zinc-900 dark:text-zinc-100 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl rounded-bl-sm shadow-xs',
    outgoingBubbleBaseClass: 'rounded-2xl rounded-br-sm shadow-sm',
    metaTextClass: 'text-zinc-500 dark:text-zinc-400',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-white/95 dark:bg-[#141824]/95 border-t border-zinc-200 dark:border-zinc-800',
    inputClass: 'bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-700/80 rounded-2xl text-zinc-900 dark:text-white',
    sendButtonShapeClass: 'rounded-2xl',
    badgeClass: 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900',
  },

  midnight_dark: {
    id: 'midnight_dark',
    name: 'Midnight Dark',
    subtitle: 'Deep indigo slate & constellation grid',
    isDark: true,
    previewGradient: 'linear-gradient(135deg, #0B1120 0%, #1E293B 100%)',
    shellClass: 'bg-[#0B1120] text-slate-100',
    headerClass: 'bg-[#0F172A]/95 border-b border-indigo-950/80 backdrop-blur-md',
    headerTextClass: 'text-slate-50 font-display tracking-wide',
    headerSubClass: 'text-indigo-300/80',
    canvasClass: 'bg-gradient-to-b from-[#0B1120] via-[#0F172A] to-[#0B1120]',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><path d="M0 40H80M40 0V80" stroke="#6366f1" stroke-opacity="0.08" stroke-width="1"/><circle cx="40" cy="40" r="1.5" fill="#818cf8" fill-opacity="0.24"/></svg>'
    ),
    listClass: 'space-y-3',
    incomingBubbleClass:
      'bg-[#172036] text-slate-100 border border-indigo-400/20 rounded-2xl rounded-tl-sm shadow-md',
    outgoingBubbleBaseClass: 'rounded-2xl rounded-tr-sm shadow-lg shadow-indigo-950/50',
    metaTextClass: 'text-indigo-300/75',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-[#0E1526]/95 border-t border-indigo-950/90 backdrop-blur-md',
    inputClass: 'bg-[#172036] border border-indigo-500/25 rounded-2xl text-slate-100 placeholder:text-indigo-300/50',
    sendButtonShapeClass: 'rounded-2xl',
    badgeClass: 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/30',
  },

  amoled_black: {
    id: 'amoled_black',
    name: 'AMOLED Black',
    subtitle: 'True pitch #000000 high-contrast studio',
    isDark: true,
    previewGradient: 'linear-gradient(135deg, #000000 0%, #111111 100%)',
    shellClass: 'bg-black text-white',
    headerClass: 'bg-black/95 border-b border-zinc-900',
    headerTextClass: 'text-white font-sans font-bold tracking-tight',
    headerSubClass: 'text-zinc-400',
    canvasClass: 'bg-black',
    patternStyle: {
      backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 0)',
      backgroundSize: '28px 28px',
    },
    listClass: 'space-y-2',
    incomingBubbleClass: 'bg-[#0E0E10] text-zinc-100 border border-zinc-800 rounded-[20px] rounded-bl-md',
    outgoingBubbleBaseClass: 'rounded-[20px] rounded-br-md border border-white/10',
    metaTextClass: 'text-zinc-500',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-black border-t border-zinc-900',
    inputClass: 'bg-[#0E0E10] border border-zinc-800 rounded-full text-white placeholder:text-zinc-500',
    sendButtonShapeClass: 'rounded-full',
    badgeClass: 'bg-zinc-900 text-zinc-100 border border-zinc-700',
  },

  glassmorphism: {
    id: 'glassmorphism',
    name: 'Glassmorphism',
    subtitle: 'Frosted translucent panes & bokeh orbs',
    isDark: true,
    previewGradient: 'linear-gradient(135deg, #312E81 0%, #7C3AED 50%, #0EA5E9 100%)',
    shellClass: 'bg-gradient-to-br from-[#1E1B4B] via-[#311B5C] to-[#0F3D5E] text-white',
    headerClass: 'bg-white/10 border-b border-white/20 backdrop-blur-xl',
    headerTextClass: 'text-white font-display font-semibold',
    headerSubClass: 'text-white/75',
    canvasClass: 'bg-[radial-gradient(circle_at_15%_20%,rgba(236,72,153,0.34),transparent_42%),radial-gradient(circle_at_85%_75%,rgba(56,189,248,0.32),transparent_45%)]',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><circle cx="42" cy="48" r="24" fill="white" fill-opacity="0.06"/><circle cx="122" cy="116" r="18" fill="white" fill-opacity="0.05"/></svg>'
    ),
    listClass: 'space-y-3',
    incomingBubbleClass:
      'bg-white/15 backdrop-blur-xl text-white border border-white/25 rounded-[22px] rounded-bl-sm shadow-xl',
    outgoingBubbleBaseClass: 'backdrop-blur-xl border border-white/25 rounded-[22px] rounded-br-sm shadow-xl',
    metaTextClass: 'text-white/75',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-white/10 border-t border-white/20 backdrop-blur-xl',
    inputClass: 'bg-white/15 border border-white/25 rounded-2xl text-white placeholder:text-white/65 backdrop-blur-md',
    sendButtonShapeClass: 'rounded-2xl',
    badgeClass: 'bg-white/20 text-white border border-white/30 backdrop-blur',
  },

  gradient_dreams: {
    id: 'gradient_dreams',
    name: 'Gradient Dreams',
    subtitle: 'Luminous lilac, rose quartz & sky wash',
    isDark: false,
    previewGradient: 'linear-gradient(135deg, #EDE9FE 0%, #FCE7F3 50%, #FFEDD5 100%)',
    shellClass: 'bg-gradient-to-br from-violet-100 via-pink-50 to-orange-50 text-zinc-900',
    headerClass: 'bg-gradient-to-r from-violet-100/90 via-pink-100/90 to-orange-100/90 border-b border-pink-200/80 backdrop-blur-md',
    headerTextClass: 'text-purple-950 font-display font-bold',
    headerSubClass: 'text-pink-700/80',
    canvasClass: 'bg-gradient-to-b from-violet-100/70 via-fuchsia-50/70 to-amber-50/70',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><path d="M0 60 Q30 30 60 60 T120 60" fill="none" stroke="#ec4899" stroke-opacity="0.11" stroke-width="2"/></svg>'
    ),
    listClass: 'space-y-2.5',
    incomingBubbleClass:
      'bg-white/90 text-zinc-900 border border-pink-200/80 rounded-3xl rounded-bl-md shadow-sm',
    outgoingBubbleBaseClass: 'rounded-3xl rounded-br-md shadow-md shadow-pink-500/15',
    metaTextClass: 'text-purple-800/65',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-white/80 border-t border-pink-200/80 backdrop-blur-md',
    inputClass: 'bg-white border border-pink-200 rounded-full text-zinc-900 placeholder:text-pink-400',
    sendButtonShapeClass: 'rounded-full',
    badgeClass: 'bg-pink-500/15 text-pink-700 border border-pink-300/60',
  },

  aurora_lights: {
    id: 'aurora_lights',
    name: 'Aurora Lights',
    subtitle: 'Northern borealis emerald & violet glow',
    isDark: true,
    previewGradient: 'linear-gradient(135deg, #061A23 0%, #10B981 55%, #7C3AED 100%)',
    shellClass: 'bg-[#05131A] text-emerald-50',
    headerClass: 'bg-[#071D26]/90 border-b border-emerald-500/25 backdrop-blur-md',
    headerTextClass: 'text-emerald-50 font-display tracking-tight',
    headerSubClass: 'text-teal-300/80',
    canvasClass:
      'bg-[radial-gradient(ellipse_at_top_left,rgba(16,185,129,0.25),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(139,92,246,0.28),transparent_55%),linear-gradient(180deg,#05131A_0%,#081C24_100%)]',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="70" viewBox="0 0 140 70"><path d="M0 45 C35 15, 70 65, 140 20" stroke="#34d399" stroke-opacity="0.14" stroke-width="1.5" fill="none"/></svg>'
    ),
    listClass: 'space-y-3',
    incomingBubbleClass:
      'bg-[#0D2631]/90 text-emerald-50 border border-emerald-400/25 rounded-2xl rounded-tl-xs shadow-lg',
    outgoingBubbleBaseClass: 'rounded-2xl rounded-br-xs shadow-lg shadow-emerald-950/60 border border-white/15',
    metaTextClass: 'text-teal-300/70',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-[#071D26]/95 border-t border-emerald-500/25 backdrop-blur-md',
    inputClass: 'bg-[#0D2631] border border-teal-400/30 rounded-2xl text-emerald-50 placeholder:text-teal-300/50',
    sendButtonShapeClass: 'rounded-2xl',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35',
  },

  ocean_blue: {
    id: 'ocean_blue',
    name: 'Ocean Blue',
    subtitle: 'Adriatic deep waters & wave ripples',
    isDark: true,
    previewGradient: 'linear-gradient(135deg, #0C4A6E 0%, #0284C7 55%, #06B6D4 100%)',
    shellClass: 'bg-[#082B44] text-sky-50',
    headerClass: 'bg-[#0A3858]/90 border-b border-sky-400/25 backdrop-blur-md',
    headerTextClass: 'text-white font-display font-semibold',
    headerSubClass: 'text-sky-200/80',
    canvasClass: 'bg-gradient-to-b from-[#072B47] via-[#0B3C61] to-[#082F4C]',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 50"><path d="M0 25 Q25 10 50 25 T100 25" fill="none" stroke="#38bdf8" stroke-opacity="0.16" stroke-width="1.5"/></svg>'
    ),
    listClass: 'space-y-2.5',
    incomingBubbleClass: 'bg-[#0F4970]/95 text-sky-50 border border-cyan-300/25 rounded-[20px] rounded-bl-sm shadow-md',
    outgoingBubbleBaseClass: 'rounded-[20px] rounded-br-sm shadow-md border border-sky-200/20',
    metaTextClass: 'text-sky-200/75',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-[#0A3554]/95 border-t border-sky-400/25',
    inputClass: 'bg-[#0E4368] border border-cyan-300/30 rounded-2xl text-white placeholder:text-sky-200/50',
    sendButtonShapeClass: 'rounded-2xl',
    badgeClass: 'bg-cyan-400/20 text-cyan-100 border border-cyan-300/35',
  },

  sunset_glow: {
    id: 'sunset_glow',
    name: 'Sunset Glow',
    subtitle: 'Golden hour coral, amber & dusk rose',
    isDark: false,
    previewGradient: 'linear-gradient(135deg, #FB7185 0%, #F97316 55%, #FBBF24 100%)',
    shellClass: 'bg-gradient-to-b from-amber-50 via-orange-50 to-rose-100 text-stone-900',
    headerClass: 'bg-gradient-to-r from-orange-100/95 via-rose-100/95 to-amber-100/95 border-b border-orange-200 backdrop-blur-md',
    headerTextClass: 'text-rose-950 font-display font-bold',
    headerSubClass: 'text-orange-700/85',
    canvasClass: 'bg-[radial-gradient(circle_at_top_right,rgba(251,146,60,0.22),transparent_50%),linear-gradient(180deg,#FFF7ED_0%,#FFE4E6_100%)]',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><circle cx="48" cy="48" r="30" fill="none" stroke="#f97316" stroke-opacity="0.11" stroke-width="1.2"/></svg>'
    ),
    listClass: 'space-y-2.5',
    incomingBubbleClass: 'bg-white/95 text-stone-900 border border-orange-200 rounded-2xl rounded-bl-sm shadow-sm',
    outgoingBubbleBaseClass: 'rounded-2xl rounded-br-sm shadow-md shadow-orange-500/15',
    metaTextClass: 'text-orange-900/65',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-orange-50/95 border-t border-orange-200',
    inputClass: 'bg-white border border-orange-200 rounded-2xl text-stone-900 placeholder:text-orange-400',
    sendButtonShapeClass: 'rounded-2xl',
    badgeClass: 'bg-orange-500/15 text-orange-800 border border-orange-300',
  },

  nature_green: {
    id: 'nature_green',
    name: 'Nature Green',
    subtitle: 'Botanical sage, bamboo & organic curves',
    isDark: false,
    previewGradient: 'linear-gradient(135deg, #ECFDF5 0%, #6EE7B7 55%, #059669 100%)',
    shellClass: 'bg-[#EEF6F0] text-emerald-950',
    headerClass: 'bg-[#E3F1E8]/95 border-b border-emerald-200/80 backdrop-blur-md',
    headerTextClass: 'text-emerald-950 font-display font-bold',
    headerSubClass: 'text-emerald-700/80',
    canvasClass: 'bg-gradient-to-b from-[#F2F8F4] to-[#E4F2E8]',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84" viewBox="0 0 84 84"><path d="M18 66 C18 38, 38 18, 66 18 C66 46, 46 66, 18 66 Z" fill="none" stroke="#10b981" stroke-opacity="0.14" stroke-width="1.3"/></svg>'
    ),
    listClass: 'space-y-2.5',
    incomingBubbleClass:
      'bg-white text-emerald-950 border border-emerald-200 rounded-tl-xs rounded-tr-2xl rounded-br-2xl rounded-bl-2xl shadow-xs',
    outgoingBubbleBaseClass: 'rounded-tr-xs rounded-tl-2xl rounded-bl-2xl rounded-br-2xl shadow-sm',
    metaTextClass: 'text-emerald-800/70',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-[#E8F4EC]/95 border-t border-emerald-200',
    inputClass: 'bg-white border border-emerald-200 rounded-2xl text-emerald-950 placeholder:text-emerald-600/50',
    sendButtonShapeClass: 'rounded-2xl',
    badgeClass: 'bg-emerald-600/15 text-emerald-800 border border-emerald-400/50',
  },

  luxury_gold: {
    id: 'luxury_gold',
    name: 'Luxury Gold',
    subtitle: 'Obsidian velvet, brass filigree & editorial serif',
    isDark: true,
    previewGradient: 'linear-gradient(135deg, #110F0A 0%, #3F2E12 55%, #D4AF37 100%)',
    shellClass: 'bg-[#0E0C08] text-amber-50',
    headerClass: 'bg-[#15120B]/95 border-b border-amber-500/30 backdrop-blur-md',
    headerTextClass: 'text-amber-100 font-serif tracking-wide',
    headerSubClass: 'text-amber-300/75',
    canvasClass: 'bg-[radial-gradient(circle_at_50%_0%,rgba(234,179,8,0.14),transparent_60%),linear-gradient(180deg,#0E0C08_0%,#17130B_100%)]',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><path d="M36 4 L68 36 L36 68 L4 36 Z" fill="none" stroke="#eab308" stroke-opacity="0.14" stroke-width="1"/></svg>'
    ),
    listClass: 'space-y-3',
    incomingBubbleClass:
      'bg-[#1B170F] text-amber-50 border border-amber-500/35 rounded-xl rounded-tl-none shadow-lg',
    outgoingBubbleBaseClass: 'rounded-xl rounded-tr-none border border-amber-300/40 shadow-lg shadow-amber-950/60',
    metaTextClass: 'text-amber-300/70',
    fontClass: 'font-serif',
    composerWrapClass: 'bg-[#15120B] border-t border-amber-500/30',
    inputClass: 'bg-[#1F1A11] border border-amber-500/35 rounded-xl text-amber-50 placeholder:text-amber-300/45',
    sendButtonShapeClass: 'rounded-xl',
    badgeClass: 'bg-amber-500/20 text-amber-200 border border-amber-400/40',
  },

  cyber_neon: {
    id: 'cyber_neon',
    name: 'Cyber Neon',
    subtitle: 'Synthwave cyber grid, scanlines & chamfered edges',
    isDark: true,
    previewGradient: 'linear-gradient(135deg, #090616 0%, #EC4899 55%, #06B6D4 100%)',
    shellClass: 'bg-[#060612] text-cyan-50',
    headerClass: 'bg-[#0B0B1E]/95 border-b border-fuchsia-500/45 backdrop-blur-md',
    headerTextClass: 'text-cyan-200 font-mono tracking-wider uppercase',
    headerSubClass: 'text-fuchsia-300/85 font-mono',
    canvasClass:
      'bg-[linear-gradient(180deg,rgba(6,6,18,0.97),rgba(17,8,34,0.98))]',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><path d="M0 32H64M32 0V64" stroke="#22d3ee" stroke-opacity="0.12" stroke-width="1"/><path d="M0 16H64M0 48H64" stroke="#f472b6" stroke-opacity="0.08" stroke-width="0.7"/></svg>'
    ),
    listClass: 'space-y-2.5',
    incomingBubbleClass:
      'bg-[#111229] text-cyan-50 border border-cyan-400/45 rounded-md rounded-tr-2xl rounded-bl-2xl shadow-[0_0_15px_rgba(34,211,238,0.16)]',
    outgoingBubbleBaseClass:
      'rounded-md rounded-tl-2xl rounded-br-2xl border border-fuchsia-400/45 shadow-[0_0_18px_rgba(236,72,153,0.22)]',
    metaTextClass: 'text-cyan-300/75 font-mono',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-[#0B0B1E] border-t border-cyan-500/40',
    inputClass: 'bg-[#12132D] border border-cyan-400/40 rounded-lg text-cyan-50 placeholder:text-cyan-300/50',
    sendButtonShapeClass: 'rounded-lg',
    badgeClass: 'bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/50 font-mono',
  },

  soft_pastel: {
    id: 'soft_pastel',
    name: 'Soft Pastel',
    subtitle: 'Cotton-candy pillows & dreamy confetti',
    isDark: false,
    previewGradient: 'linear-gradient(135deg, #FCE7F3 0%, #E0E7FF 50%, #DCFCE7 100%)',
    shellClass: 'bg-[#FDF4FA] text-slate-800',
    headerClass: 'bg-[#FFF5FB]/95 border-b border-fuchsia-200/70 backdrop-blur-md',
    headerTextClass: 'text-fuchsia-950 font-display font-bold',
    headerSubClass: 'text-violet-600/80',
    canvasClass: 'bg-gradient-to-br from-[#FDF4FA] via-[#F3F4FF] to-[#F0FDF7]',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90" viewBox="0 0 90 90"><circle cx="22" cy="24" r="4" fill="#f472b6" fill-opacity="0.16"/><circle cx="68" cy="64" r="5" fill="#818cf8" fill-opacity="0.14"/><circle cx="65" cy="22" r="3" fill="#34d399" fill-opacity="0.18"/></svg>'
    ),
    listClass: 'space-y-3',
    incomingBubbleClass:
      'bg-white/95 text-slate-800 border border-violet-200/80 rounded-[26px] rounded-bl-lg shadow-sm',
    outgoingBubbleBaseClass: 'rounded-[26px] rounded-br-lg shadow-sm',
    metaTextClass: 'text-violet-700/65',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-white/90 border-t border-fuchsia-200/70',
    inputClass: 'bg-[#FAF5FF] border border-violet-200 rounded-full text-slate-800 placeholder:text-violet-400',
    sendButtonShapeClass: 'rounded-full',
    badgeClass: 'bg-violet-100 text-violet-800 border border-violet-200',
  },

  material_modern: {
    id: 'material_modern',
    name: 'Material Modern',
    subtitle: 'Tonal elevation containers & structured rhythm',
    isDark: false,
    previewGradient: 'linear-gradient(135deg, #E2E8F0 0%, #CBD5E1 50%, #4F46E5 100%)',
    shellClass: 'bg-[#EFF2F7] dark:bg-[#171923] text-slate-900 dark:text-slate-100',
    headerClass: 'bg-[#E3E8F2] dark:bg-[#1E2230] border-b border-slate-300/80 dark:border-slate-700',
    headerTextClass: 'text-slate-900 dark:text-white font-display font-bold tracking-tight',
    headerSubClass: 'text-slate-600 dark:text-slate-300',
    canvasClass: 'bg-[#EFF2F7] dark:bg-[#171923]',
    patternStyle: {
      backgroundImage: 'linear-gradient(45deg, rgba(100,116,139,0.04) 25%, transparent 25%)',
      backgroundSize: '24px 24px',
    },
    listClass: 'space-y-2',
    incomingBubbleClass:
      'bg-[#FFFFFF] dark:bg-[#242938] text-slate-900 dark:text-slate-100 rounded-2xl rounded-bl-[4px] shadow-xs',
    outgoingBubbleBaseClass: 'rounded-2xl rounded-br-[4px] shadow-sm',
    metaTextClass: 'text-slate-500 dark:text-slate-400',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-[#E3E8F2] dark:bg-[#1E2230] border-t border-slate-300/70 dark:border-slate-700',
    inputClass: 'bg-white dark:bg-[#2A3042] border border-slate-300 dark:border-slate-600 rounded-3xl text-slate-900 dark:text-white',
    sendButtonShapeClass: 'rounded-2xl',
    badgeClass: 'bg-slate-900/10 dark:bg-white/10 text-slate-800 dark:text-slate-100',
  },

  galaxy_space: {
    id: 'galaxy_space',
    name: 'Galaxy Space',
    subtitle: 'Deep nebula cosmos & twinkling starfield',
    isDark: true,
    previewGradient: 'linear-gradient(135deg, #060417 0%, #312E81 55%, #9333EA 100%)',
    shellClass: 'bg-[#050414] text-indigo-50',
    headerClass: 'bg-[#0A0822]/90 border-b border-purple-500/30 backdrop-blur-md',
    headerTextClass: 'text-white font-display tracking-wide',
    headerSubClass: 'text-purple-300/80',
    canvasClass:
      'bg-[radial-gradient(ellipse_at_20%_30%,rgba(147,51,234,0.28),transparent_50%),radial-gradient(ellipse_at_80%_75%,rgba(59,130,246,0.25),transparent_50%),#050414]',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><circle cx="16" cy="20" r="1.2" fill="#fff" fill-opacity="0.65"/><circle cx="78" cy="14" r="1.8" fill="#c084fc" fill-opacity="0.7"/><circle cx="48" cy="64" r="1" fill="#93c5fd" fill-opacity="0.6"/><circle cx="102" cy="88" r="1.5" fill="#fff" fill-opacity="0.55"/><circle cx="24" cy="96" r="1" fill="#e9d5ff" fill-opacity="0.65"/></svg>'
    ),
    listClass: 'space-y-3',
    incomingBubbleClass:
      'bg-[#131033]/90 text-indigo-50 border border-purple-400/30 rounded-2xl rounded-bl-sm shadow-lg shadow-purple-950/50',
    outgoingBubbleBaseClass: 'rounded-2xl rounded-br-sm border border-purple-300/25 shadow-lg shadow-purple-950/60',
    metaTextClass: 'text-purple-300/75',
    fontClass: 'font-sans',
    composerWrapClass: 'bg-[#0A0822]/95 border-t border-purple-500/30 backdrop-blur-md',
    inputClass: 'bg-[#141136] border border-purple-400/30 rounded-2xl text-white placeholder:text-purple-300/50',
    sendButtonShapeClass: 'rounded-2xl',
    badgeClass: 'bg-purple-500/25 text-purple-100 border border-purple-400/40',
  },

  premium_elegant: {
    id: 'premium_elegant',
    name: 'Premium Elegant',
    subtitle: 'Warm ivory silk, editorial serif & tailored frames',
    isDark: false,
    previewGradient: 'linear-gradient(135deg, #FAF7F2 0%, #EAE0D5 60%, #7C6A58 100%)',
    shellClass: 'bg-[#FAF7F2] text-stone-900',
    headerClass: 'bg-[#F5EFE6]/95 border-b border-stone-300/80 backdrop-blur-md',
    headerTextClass: 'text-stone-900 font-serif font-semibold tracking-tight',
    headerSubClass: 'text-stone-600',
    canvasClass: 'bg-[#FAF7F2]',
    patternStyle: makePatternSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><path d="M0 48L48 0M-12 12L12 -12M36 60L60 36" stroke="#78716c" stroke-opacity="0.08" stroke-width="1"/></svg>'
    ),
    listClass: 'space-y-3',
    incomingBubbleClass:
      'bg-white text-stone-900 border border-stone-300/80 rounded-lg shadow-xs',
    outgoingBubbleBaseClass: 'rounded-lg shadow-sm border border-black/10',
    metaTextClass: 'text-stone-500',
    fontClass: 'font-serif',
    composerWrapClass: 'bg-[#F5EFE6]/95 border-t border-stone-300/80',
    inputClass: 'bg-white border border-stone-300 rounded-lg text-stone-900 placeholder:text-stone-400',
    sendButtonShapeClass: 'rounded-lg',
    badgeClass: 'bg-stone-800 text-stone-100',
  },
};

export const CHAT_THEME_LIST: ChatThemeConfig[] = Object.values(CHAT_THEMES);

export const ACCENT_COLORS: Record<AccentColorId, AccentColorConfig> = {
  purple: {
    id: 'purple',
    name: 'Purple',
    hex: '#8B5CF6',
    swatchStyle: { background: 'linear-gradient(135deg, #7C3AED 0%, #A855F7 100%)' },
    outgoingGradientStyle: { background: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)' },
    outgoingTextClass: 'text-white',
    accentBgClass: 'bg-purple-600 text-white',
    accentTextClass: 'text-purple-600 dark:text-purple-400',
    accentBorderClass: 'border-purple-500',
    softTintClass: 'bg-purple-500/15 text-purple-600 dark:text-purple-300',
  },
  orange: {
    id: 'orange',
    name: 'Orange',
    hex: '#F97316',
    swatchStyle: { background: 'linear-gradient(135deg, #EA580C 0%, #FB923C 100%)' },
    outgoingGradientStyle: { background: 'linear-gradient(135deg, #EA580C 0%, #F97316 100%)' },
    outgoingTextClass: 'text-white',
    accentBgClass: 'bg-orange-500 text-white',
    accentTextClass: 'text-orange-500 dark:text-orange-400',
    accentBorderClass: 'border-orange-500',
    softTintClass: 'bg-orange-500/15 text-orange-600 dark:text-orange-300',
  },
  pink: {
    id: 'pink',
    name: 'Pink',
    hex: '#EC4899',
    swatchStyle: { background: 'linear-gradient(135deg, #DB2777 0%, #F472B6 100%)' },
    outgoingGradientStyle: { background: 'linear-gradient(135deg, #DB2777 0%, #EC4899 100%)' },
    outgoingTextClass: 'text-white',
    accentBgClass: 'bg-pink-600 text-white',
    accentTextClass: 'text-pink-600 dark:text-pink-400',
    accentBorderClass: 'border-pink-500',
    softTintClass: 'bg-pink-500/15 text-pink-600 dark:text-pink-300',
  },
  blue: {
    id: 'blue',
    name: 'Blue',
    hex: '#3B82F6',
    swatchStyle: { background: 'linear-gradient(135deg, #2563EB 0%, #60A5FA 100%)' },
    outgoingGradientStyle: { background: 'linear-gradient(135deg, #2563EB 0%, #3B82F6 100%)' },
    outgoingTextClass: 'text-white',
    accentBgClass: 'bg-blue-600 text-white',
    accentTextClass: 'text-blue-600 dark:text-blue-400',
    accentBorderClass: 'border-blue-500',
    softTintClass: 'bg-blue-500/15 text-blue-600 dark:text-blue-300',
  },
  green: {
    id: 'green',
    name: 'Green',
    hex: '#22C55E',
    swatchStyle: { background: 'linear-gradient(135deg, #16A34A 0%, #22C55E 100%)' },
    outgoingGradientStyle: { background: 'linear-gradient(135deg, #15803D 0%, #22C55E 100%)' },
    outgoingTextClass: 'text-white',
    accentBgClass: 'bg-green-600 text-white',
    accentTextClass: 'text-green-600 dark:text-green-400',
    accentBorderClass: 'border-green-500',
    softTintClass: 'bg-green-500/15 text-green-700 dark:text-green-300',
  },
  red: {
    id: 'red',
    name: 'Red',
    hex: '#EF4444',
    swatchStyle: { background: 'linear-gradient(135deg, #DC2626 0%, #F87171 100%)' },
    outgoingGradientStyle: { background: 'linear-gradient(135deg, #DC2626 0%, #EF4444 100%)' },
    outgoingTextClass: 'text-white',
    accentBgClass: 'bg-red-600 text-white',
    accentTextClass: 'text-red-600 dark:text-red-400',
    accentBorderClass: 'border-red-500',
    softTintClass: 'bg-red-500/15 text-red-600 dark:text-red-300',
  },
  cyan: {
    id: 'cyan',
    name: 'Cyan',
    hex: '#06B6D4',
    swatchStyle: { background: 'linear-gradient(135deg, #0891B2 0%, #22D3EE 100%)' },
    outgoingGradientStyle: { background: 'linear-gradient(135deg, #0E7490 0%, #06B6D4 100%)' },
    outgoingTextClass: 'text-white',
    accentBgClass: 'bg-cyan-600 text-white',
    accentTextClass: 'text-cyan-600 dark:text-cyan-300',
    accentBorderClass: 'border-cyan-500',
    softTintClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
  },
  gold: {
    id: 'gold',
    name: 'Gold',
    hex: '#EAB308',
    swatchStyle: { background: 'linear-gradient(135deg, #CA8A04 0%, #FACC15 100%)' },
    outgoingGradientStyle: { background: 'linear-gradient(135deg, #CA8A04 0%, #FACC15 100%)' },
    outgoingTextClass: 'text-zinc-950',
    accentBgClass: 'bg-amber-400 text-zinc-950',
    accentTextClass: 'text-amber-600 dark:text-amber-400',
    accentBorderClass: 'border-amber-400',
    softTintClass: 'bg-amber-500/20 text-amber-800 dark:text-amber-300',
  },
  teal: {
    id: 'teal',
    name: 'Teal',
    hex: '#14B8A6',
    swatchStyle: { background: 'linear-gradient(135deg, #0D9488 0%, #2DD4BF 100%)' },
    outgoingGradientStyle: { background: 'linear-gradient(135deg, #0F766E 0%, #14B8A6 100%)' },
    outgoingTextClass: 'text-white',
    accentBgClass: 'bg-teal-600 text-white',
    accentTextClass: 'text-teal-600 dark:text-teal-300',
    accentBorderClass: 'border-teal-500',
    softTintClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
  },
  white: {
    id: 'white',
    name: 'White',
    hex: '#F8FAFC',
    swatchStyle: { background: 'linear-gradient(135deg, #FFFFFF 0%, #E2E8F0 100%)', border: '1px solid #CBD5E1' },
    outgoingGradientStyle: { background: 'linear-gradient(135deg, #FFFFFF 0%, #E2E8F0 100%)' },
    outgoingTextClass: 'text-zinc-950',
    accentBgClass: 'bg-white text-zinc-950 border border-zinc-300',
    accentTextClass: 'text-zinc-800 dark:text-white',
    accentBorderClass: 'border-zinc-300',
    softTintClass: 'bg-white/25 text-zinc-900 dark:text-white border border-zinc-300/40',
  },
};

export const ACCENT_COLOR_LIST: AccentColorConfig[] = Object.values(ACCENT_COLORS);

const LEGACY_THEME_MAP: Record<string, ChatThemeId> = {
  purple: 'classic_minimal',
  sunset: 'sunset_glow',
  ocean: 'ocean_blue',
  emerald: 'nature_green',
  midnight: 'midnight_dark',
  pink: 'soft_pastel',
};

export function getResolvedChatTheme(raw?: string | null): ChatThemeConfig {
  if (!raw) return CHAT_THEMES.classic_minimal;
  if (raw in CHAT_THEMES) return CHAT_THEMES[raw as ChatThemeId];
  if (raw in LEGACY_THEME_MAP) return CHAT_THEMES[LEGACY_THEME_MAP[raw]];
  return CHAT_THEMES.classic_minimal;
}

export function getResolvedAccentColor(raw?: string | null): AccentColorConfig {
  if (!raw) return ACCENT_COLORS.purple;
  if (raw in ACCENT_COLORS) return ACCENT_COLORS[raw as AccentColorId];
  return ACCENT_COLORS.purple;
}
