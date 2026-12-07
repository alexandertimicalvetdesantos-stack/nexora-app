export type UniverseCategoryId =
  | 'basic'
  | 'advanced'
  | 'message_universe'
  | 'reels_universe'
  | 'friend_universe'
  | 'sports_universe'
  | 'ai_universe'
  | 'future_lab'
  | 'creator_universe'
  | 'learning_universe';

export type UniverseFeatureStatus = 'live' | 'prototype' | 'coming_soon';

export type UniverseIconName =
  | 'sparkles'
  | 'bot'
  | 'compass'
  | 'wand'
  | 'dna'
  | 'heart_handshake'
  | 'network'
  | 'shield_check'
  | 'images'
  | 'film'
  | 'tv'
  | 'music'
  | 'popcorn'
  | 'radio'
  | 'orbit'
  | 'history'
  | 'hourglass'
  | 'passport'
  | 'fingerprint'
  | 'layers'
  | 'smile_plus'
  | 'globe'
  | 'briefcase'
  | 'calendar_clock'
  | 'target'
  | 'zap'
  | 'timer'
  | 'flame'
  | 'trophy'
  | 'send'
  | 'folder_heart'
  | 'book_open'
  | 'users_round'
  | 'languages'
  | 'mic'
  | 'phone_call'
  | 'monitor_up'
  | 'newspaper'
  | 'bar_chart'
  | 'swords'
  | 'graduation_cap'
  | 'brain'
  | 'radar'
  | 'shield_alert'
  | 'map_pin'
  | 'building'
  | 'calendar'
  | 'message_square'
  | 'home'
  | 'search';

export interface UniverseCategory {
  id: UniverseCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  accentGradient: string;
  accentText: string;
}

export interface UniverseFeature {
  id: string;
  name: string;
  category: UniverseCategoryId;
  description: string;
  icon: UniverseIconName;
  gradient: string;
  surfaceTint: string;
  status: UniverseFeatureStatus;
  featured?: boolean;
  recommended?: boolean;
  keywords: string[];
  comingSoonDetails?: string[];
  integrationNote?: string;
}

export const UNIVERSE_CATEGORIES: UniverseCategory[] = [
  {
    id: 'basic',
    label: 'Basic Features',
    shortLabel: 'Basic',
    description: 'Core NEXORA essentials: feed, notes, search, communities, and music.',
    accentGradient: 'from-purple-600 via-pink-500 to-orange-500',
    accentText: 'text-purple-600 dark:text-purple-400',
  },
  {
    id: 'advanced',
    label: 'Advanced Features',
    shortLabel: 'Advanced',
    description: 'Identity tools, passports, archives, capsules, and AI trust protection.',
    accentGradient: 'from-violet-600 via-purple-600 to-indigo-600',
    accentText: 'text-violet-600 dark:text-violet-400',
  },
  {
    id: 'message_universe',
    label: 'Message Universe',
    shortLabel: 'Messages',
    description: '2040 communication: real-time translation, voice-to-text, summaries, and WebRTC calls.',
    accentGradient: 'from-purple-600 via-fuchsia-500 to-pink-500',
    accentText: 'text-fuchsia-600 dark:text-fuchsia-400',
  },
  {
    id: 'reels_universe',
    label: 'Reels Universe',
    shortLabel: 'Reels',
    description: 'Short-form video creation, Dream-to-Reel storyboards, and discovery.',
    accentGradient: 'from-orange-500 via-pink-500 to-purple-600',
    accentText: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'friend_universe',
    label: 'Friend Universe',
    shortLabel: 'Friends',
    description: 'Mutual Facebook-style friendships: Friendship Galaxy, DNA, memories, and missions.',
    accentGradient: 'from-pink-600 via-rose-500 to-orange-500',
    accentText: 'text-pink-600 dark:text-pink-400',
  },
  {
    id: 'sports_universe',
    label: 'Sports Universe',
    shortLabel: 'Sports',
    description: 'Real live scores, standings, verified news, AI match insights, and non-monetary predictions.',
    accentGradient: 'from-amber-500 via-orange-500 to-pink-600',
    accentText: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'ai_universe',
    label: 'AI Universe',
    shortLabel: 'AI World',
    description: 'Live Google Gemini intelligence, AI Twin, Dream Builder, and Life Assistant.',
    accentGradient: 'from-purple-600 via-indigo-500 to-pink-500',
    accentText: 'text-purple-600 dark:text-purple-400',
  },
  {
    id: 'future_lab',
    label: 'Future Lab',
    shortLabel: 'Future Lab',
    description: '2040 frontier prototypes and upcoming spatial & ambient concepts.',
    accentGradient: 'from-indigo-600 via-purple-600 to-fuchsia-500',
    accentText: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'creator_universe',
    label: 'Creator Universe',
    shortLabel: 'Creator',
    description: 'AI content toolkit, curated portfolios, scheduling, and global stories.',
    accentGradient: 'from-fuchsia-600 via-pink-500 to-amber-500',
    accentText: 'text-fuchsia-600 dark:text-fuchsia-400',
  },
  {
    id: 'learning_universe',
    label: 'Learning Universe',
    shortLabel: 'Learning',
    description: 'Future Academy micro-courses, missions, achievements, and live events.',
    accentGradient: 'from-purple-500 via-orange-500 to-amber-500',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
];

export const UNIVERSE_FEATURES: UniverseFeature[] = [
  // ==================== 1. BASIC FEATURES ====================
  {
    id: 'music-room',
    name: 'Music Universe',
    category: 'basic',
    description: 'Search global tracks, listen to licensed 30s previews, and save favorites.',
    icon: 'music',
    gradient: 'from-pink-600 via-purple-600 to-orange-500',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'live',
    recommended: true,
    keywords: ['music', 'songs', 'audio', 'preview', 'itunes', 'room'],
  },
  {
    id: 'explore-hub',
    name: 'Explore & Search',
    category: 'basic',
    description: 'Search real members, public posts, active hashtags, and places across NEXORA.',
    icon: 'search',
    gradient: 'from-purple-600 via-pink-500 to-orange-400',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    keywords: ['explore', 'search', 'hashtags', 'discover', 'people'],
  },
  {
    id: 'community-challenges',
    name: 'Communities & Groups',
    category: 'basic',
    description: 'Join or launch real NEXORA communities around shared interests.',
    icon: 'flame',
    gradient: 'from-orange-500 via-rose-500 to-pink-600',
    surfaceTint: 'hover:border-orange-500/50',
    status: 'live',
    keywords: ['community', 'groups', 'challenges', 'clubs'],
  },

  // ==================== 2. ADVANCED FEATURES ====================
  {
    id: 'social-passport',
    name: 'Social Passport',
    category: 'advanced',
    description: 'Verified NEXORA citizen passport card with scannable QR code and real stats.',
    icon: 'passport',
    gradient: 'from-purple-700 via-fuchsia-600 to-orange-500',
    surfaceTint: 'hover:border-fuchsia-500/50',
    status: 'live',
    featured: true,
    recommended: true,
    keywords: ['passport', 'qr', 'card', 'share', 'badge'],
  },
  {
    id: 'digital-identity',
    name: 'Digital Identity',
    category: 'advanced',
    description: 'Manage your public persona, profile accent theme, and privacy mode.',
    icon: 'fingerprint',
    gradient: 'from-slate-800 via-purple-700 to-pink-600',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    keywords: ['identity', 'profile', 'theme', 'privacy'],
  },
  {
    id: 'time-capsule',
    name: 'Time Capsule 2040',
    category: 'advanced',
    description: 'Seal a private note or memory locked until a future date you pick.',
    icon: 'hourglass',
    gradient: 'from-purple-600 via-pink-600 to-amber-500',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    featured: true,
    keywords: ['capsule', 'future', 'lock', 'memory', '2040', 'vault'],
  },
  {
    id: 'social-time-machine',
    name: 'Social Time Machine',
    category: 'advanced',
    description: 'Browse your real posts, drafts, and notes chronologically by month.',
    icon: 'history',
    gradient: 'from-violet-600 via-purple-500 to-orange-400',
    surfaceTint: 'hover:border-violet-500/50',
    status: 'live',
    keywords: ['archive', 'history', 'timeline', 'past'],
  },
  {
    id: 'trust-shield-ai',
    name: 'Trust Shield AI',
    category: 'advanced',
    description: 'Check comments, links, or messages for spam, scams, or harassment with Gemini.',
    icon: 'shield_alert',
    gradient: 'from-indigo-600 via-purple-600 to-rose-500',
    surfaceTint: 'hover:border-indigo-500/50',
    status: 'live',
    recommended: true,
    keywords: ['safety', 'security', 'trust', 'shield', 'spam', 'moderation'],
  },

  // ==================== 3. MESSAGE UNIVERSE — 2040 ====================
  {
    id: 'universal-language-bridge',
    name: 'Universal Language Bridge',
    category: 'message_universe',
    description: 'Real-time AI translation across Nepali, Hindi, English, Spanish, Japanese & more.',
    icon: 'languages',
    gradient: 'from-purple-600 via-fuchsia-500 to-orange-500',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    featured: true,
    keywords: ['translate', 'language', 'nepali', 'hindi', 'bridge', 'chat'],
  },
  {
    id: 'ai-message-twin',
    name: 'AI Message Twin',
    category: 'message_universe',
    description: 'Draft reply suggestions in your tone — never sends without your explicit approval.',
    icon: 'bot',
    gradient: 'from-violet-600 via-purple-500 to-pink-500',
    surfaceTint: 'hover:border-violet-500/50',
    status: 'live',
    keywords: ['twin', 'message', 'reply', 'draft', 'consent'],
  },
  {
    id: 'voice-to-text',
    name: 'Voice-to-Text Messenger',
    category: 'message_universe',
    description: 'Dictate messages using browser speech recognition and send directly to friends.',
    icon: 'mic',
    gradient: 'from-pink-600 via-rose-500 to-orange-500',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'prototype',
    keywords: ['voice', 'speech', 'dictate', 'microphone', 'audio'],
    integrationNote: 'Uses native browser Web Speech API on compatible Chromium/Safari/Android browsers.',
  },
  {
    id: 'ai-group-summaries',
    name: 'AI Group Summaries',
    category: 'message_universe',
    description: 'Summarize recent messages from any of your real NEXORA conversations.',
    icon: 'message_square',
    gradient: 'from-fuchsia-600 via-purple-600 to-indigo-500',
    surfaceTint: 'hover:border-fuchsia-500/50',
    status: 'live',
    keywords: ['summary', 'group', 'chat', 'recap', 'ai'],
  },
  {
    id: 'future-message',
    name: 'Scheduled & Future Messages',
    category: 'message_universe',
    description: 'Compose timed messages for friends and deliver them directly into chat.',
    icon: 'send',
    gradient: 'from-purple-600 via-pink-500 to-orange-500',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    keywords: ['schedule', 'future', 'message', 'birthday', 'timer'],
  },
  {
    id: 'group-activities',
    name: 'Group Activities & Sync',
    category: 'message_universe',
    description: 'Start multi-friend group chats synced in real time across devices via Firestore.',
    icon: 'users_round',
    gradient: 'from-violet-600 via-fuchsia-500 to-orange-500',
    surfaceTint: 'hover:border-violet-500/50',
    status: 'live',
    keywords: ['group', 'sync', 'multi-device', 'chat', 'plans'],
  },
  {
    id: 'audio-video-calls',
    name: 'Audio, Video & Screen Share',
    category: 'message_universe',
    description: 'Launch live WebRTC 1:1 audio/video calls with consent-based screen sharing.',
    icon: 'phone_call',
    gradient: 'from-purple-600 via-pink-500 to-rose-500',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'live',
    keywords: ['call', 'audio', 'video', 'webrtc', 'screen share'],
  },
  {
    id: 'memory-messenger',
    name: 'Memory Messenger',
    category: 'message_universe',
    description: 'Search and resurface meaningful past messages across your conversations.',
    icon: 'history',
    gradient: 'from-indigo-600 via-purple-500 to-pink-500',
    surfaceTint: 'hover:border-indigo-500/50',
    status: 'live',
    keywords: ['memory', 'search', 'messages', 'history'],
  },
  {
    id: 'holochat-3d',
    name: 'HoloChat 3D',
    category: 'message_universe',
    description: 'Interactive 3D-perspective spatial avatar stage with live WebSocket sync & WebRTC calls.',
    icon: 'orbit',
    gradient: 'from-indigo-700 via-purple-600 to-pink-500',
    surfaceTint: 'hover:border-indigo-500/50',
    status: 'prototype',
    keywords: ['hologram', '3d', 'xr', 'ar', 'spatial', '2040'],
    integrationNote: 'Live WebSocket spatial stage & WebRTC calls work today; true volumetric AR depth requires XR hardware.',
  },
  {
    id: 'parallel-chat-world',
    name: 'Parallel Chat World',
    category: 'message_universe',
    description: 'Branching multi-topic hangout threads synced in real time with mutual friends.',
    icon: 'layers',
    gradient: 'from-purple-600 via-indigo-500 to-fuchsia-500',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    keywords: ['parallel', 'chat', 'threads', 'world'],
  },
  {
    id: 'shared-albums',
    name: 'Shared Media Rooms',
    category: 'message_universe',
    description: 'Collaborative multi-friend photo & video albums backed by Firestore and media uploads.',
    icon: 'folder_heart',
    gradient: 'from-pink-500 via-purple-500 to-indigo-500',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'live',
    keywords: ['albums', 'media', 'rooms', 'shared', 'photos'],
  },

  // ==================== 4. REELS UNIVERSE — 2040 ====================
  {
    id: 'parallel-reel',
    name: 'Parallel Reels',
    category: 'reels_universe',
    description: 'Watch and create vertical short-form reels with licensed audio & filters.',
    icon: 'film',
    gradient: 'from-orange-500 via-pink-500 to-purple-600',
    surfaceTint: 'hover:border-orange-500/50',
    status: 'live',
    featured: true,
    keywords: ['reels', 'video', 'short', 'vertical'],
  },
  {
    id: 'dream-to-reel',
    name: 'Dream-to-Reel Studio',
    category: 'reels_universe',
    description: 'Turn any text concept into a shot-by-shot Reel storyboard, script, hook & audio vibe.',
    icon: 'wand',
    gradient: 'from-fuchsia-600 via-pink-500 to-orange-500',
    surfaceTint: 'hover:border-fuchsia-500/50',
    status: 'prototype',
    recommended: true,
    keywords: ['dream', 'reel', 'script', 'storyboard', 'ai', 'thumbnail'],
    integrationNote: 'Generates AI shot lists, hooks, chapter markers, and thumbnail concepts via Gemini.',
  },
  {
    id: 'mindmatch-discovery',
    name: 'MindMatch Discovery',
    category: 'reels_universe',
    description: 'Discover public reels and videos matched to topics and hashtags you pick.',
    icon: 'brain',
    gradient: 'from-purple-600 via-pink-500 to-amber-500',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    keywords: ['discover', 'reels', 'recommend', 'mindmatch'],
  },
  {
    id: 'reality-reels',
    name: 'Reality Reels & Living Reels',
    category: 'reels_universe',
    description: 'Interactive live-filtered Reel viewer with real-time Firestore audience polls.',
    icon: 'tv',
    gradient: 'from-rose-600 via-orange-500 to-purple-600',
    surfaceTint: 'hover:border-rose-500/50',
    status: 'live',
    keywords: ['ar', 'reality', 'living', 'interactive', 'polls'],
  },
  {
    id: 'ai-video-editor',
    name: 'AI Video Editor & Multi-Creator',
    category: 'reels_universe',
    description: 'Trim video loops, apply live filters, capture thumbnails, stream AI captions & publish.',
    icon: 'layers',
    gradient: 'from-orange-500 via-amber-500 to-pink-500',
    surfaceTint: 'hover:border-orange-500/50',
    status: 'live',
    keywords: ['editor', 'video', 'thumbnail', 'chapters', 'trim'],
  },

  // ==================== 5. FRIEND UNIVERSE — 2040 ====================
  {
    id: 'friendship-galaxy',
    name: 'Friendship Galaxy',
    category: 'friend_universe',
    description: 'Interactive orbital map of your real mutual friends and live active presence.',
    icon: 'orbit',
    gradient: 'from-purple-600 via-pink-500 to-orange-400',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'prototype',
    featured: true,
    keywords: ['galaxy', 'friends', 'orbital', 'graph', 'mutual'],
    integrationNote: 'Renders live from your real accepted Firestore mutual friendships.',
  },
  {
    id: 'friendship-dna',
    name: 'Interest & Friendship DNA',
    category: 'friend_universe',
    description: 'Explore mutual friend overlap and real shared connections across NEXORA.',
    icon: 'dna',
    gradient: 'from-pink-600 via-rose-500 to-orange-500',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'live',
    recommended: true,
    keywords: ['friends', 'mutual', 'dna', 'overlap'],
  },
  {
    id: 'interest-bridge',
    name: 'Friend Suggestions & Bridge',
    category: 'friend_universe',
    description: 'Discover real members by shared bio topics or city and send Friend Requests.',
    icon: 'network',
    gradient: 'from-purple-500 via-pink-500 to-rose-500',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    keywords: ['suggestions', 'people', 'add friend', 'mutual'],
  },
  {
    id: 'friend-anniversaries',
    name: 'Friend Anniversaries',
    category: 'friend_universe',
    description: 'Celebrate exact connection dates and milestones with your mutual friends.',
    icon: 'calendar',
    gradient: 'from-rose-500 via-pink-500 to-amber-500',
    surfaceTint: 'hover:border-rose-500/50',
    status: 'live',
    keywords: ['anniversary', 'dates', 'milestone', 'friends'],
  },
  {
    id: 'trusted-circle',
    name: 'Trusted Circle & Activity Controls',
    category: 'friend_universe',
    description: 'Organize closest mutual friends and control presence visibility.',
    icon: 'shield_check',
    gradient: 'from-orange-500 via-rose-500 to-pink-600',
    surfaceTint: 'hover:border-orange-500/50',
    status: 'live',
    keywords: ['close friends', 'trusted', 'circle', 'privacy'],
  },
  {
    id: 'shared-memories',
    name: 'Shared Memories & Time Machine',
    category: 'friend_universe',
    description: 'Revisit real photo and video moments shared between you and your friends.',
    icon: 'images',
    gradient: 'from-pink-500 via-orange-400 to-amber-500',
    surfaceTint: 'hover:border-amber-500/50',
    status: 'live',
    keywords: ['memories', 'photos', 'throwback', 'friends'],
  },
  {
    id: 'friendverse-rooms',
    name: 'FriendVerse Virtual Rooms',
    category: 'friend_universe',
    description: 'Live mutual-friends hangout rooms with shared sticky-note boards & real-time chat.',
    icon: 'heart_handshake',
    gradient: 'from-purple-600 via-fuchsia-500 to-rose-500',
    surfaceTint: 'hover:border-fuchsia-500/50',
    status: 'live',
    keywords: ['friendverse', 'virtual', 'rooms', 'board', 'hangout'],
  },

  // ==================== 6. SPORTS UNIVERSE — GLOBAL SPORTS CENTER ====================
  {
    id: 'live-score-center',
    name: 'Live Score Center',
    category: 'sports_universe',
    description: 'Real-time official scores across Football, Cricket, Basketball, Tennis & Volleyball.',
    icon: 'radio',
    gradient: 'from-orange-500 via-pink-500 to-purple-600',
    surfaceTint: 'hover:border-orange-500/50',
    status: 'live',
    featured: true,
    recommended: true,
    keywords: ['sports', 'live', 'scores', 'football', 'cricket', 'nba', 'tennis'],
  },
  {
    id: 'score-prediction',
    name: 'Score Prediction Arena',
    category: 'sports_universe',
    description: 'Free non-monetary match predictions, verified point scoring & leaderboards.',
    icon: 'trophy',
    gradient: 'from-amber-500 via-orange-500 to-pink-600',
    surfaceTint: 'hover:border-amber-500/50',
    status: 'live',
    featured: true,
    recommended: true,
    keywords: ['predict', 'points', 'leaderboard', 'trophies', 'winner', 'score'],
  },
  {
    id: 'football-universe',
    name: 'Football Universe',
    category: 'sports_universe',
    description: 'Premier League, La Liga, Serie A, Bundesliga & Champions League live fixtures.',
    icon: 'globe',
    gradient: 'from-emerald-600 via-teal-500 to-purple-600',
    surfaceTint: 'hover:border-emerald-500/50',
    status: 'live',
    keywords: ['football', 'soccer', 'epl', 'laliga', 'ucl', 'champions league'],
  },
  {
    id: 'cricket-universe',
    name: 'Cricket Universe',
    category: 'sports_universe',
    description: 'Live international & IPL cricket scoreboards with official feed timestamps.',
    icon: 'flame',
    gradient: 'from-orange-500 via-amber-500 to-rose-500',
    surfaceTint: 'hover:border-orange-500/50',
    status: 'live',
    keywords: ['cricket', 'ipl', 't20', 'odi', 'test'],
  },
  {
    id: 'basketball-universe',
    name: 'Basketball Universe',
    category: 'sports_universe',
    description: 'NBA & WNBA live scores, team records, box timelines, and standings.',
    icon: 'target',
    gradient: 'from-orange-600 via-red-500 to-purple-600',
    surfaceTint: 'hover:border-orange-500/50',
    status: 'live',
    keywords: ['basketball', 'nba', 'wnba', 'hoops'],
  },
  {
    id: 'live-match-timeline',
    name: 'Live Match Timeline',
    category: 'sports_universe',
    description: 'Minute-by-minute scoring plays, cards, and key match events from official feeds.',
    icon: 'timer',
    gradient: 'from-pink-600 via-orange-500 to-amber-400',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'live',
    keywords: ['timeline', 'events', 'goals', 'cards', 'live'],
  },
  {
    id: 'ai-match-predictor',
    name: 'AI Match Predictor',
    category: 'sports_universe',
    description: 'Gemini tactical match breakdowns based on real team records (informational only).',
    icon: 'sparkles',
    gradient: 'from-purple-600 via-fuchsia-500 to-orange-500',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    keywords: ['ai', 'predictor', 'analysis', 'tactics', 'preview'],
  },
  {
    id: 'league-explorer',
    name: 'League Explorer & Team Universe',
    category: 'sports_universe',
    description: 'Official league tables, wins/draws/losses, goal difference, and team standings.',
    icon: 'bar_chart',
    gradient: 'from-violet-600 via-purple-600 to-orange-500',
    surfaceTint: 'hover:border-violet-500/50',
    status: 'live',
    keywords: ['league', 'standings', 'table', 'teams', 'rank'],
  },
  {
    id: 'sports-news-radar',
    name: 'Sports News Radar',
    category: 'sports_universe',
    description: 'Verified breaking sports headlines and articles pulled from ESPN feeds.',
    icon: 'newspaper',
    gradient: 'from-rose-600 via-pink-500 to-orange-500',
    surfaceTint: 'hover:border-rose-500/50',
    status: 'live',
    keywords: ['news', 'headlines', 'espn', 'verified', 'transfers'],
  },
  {
    id: 'match-comparison-lab',
    name: 'Match Comparison & Player Intel',
    category: 'sports_universe',
    description: 'Compare two teams or ask Gemini for player profiles, roles, and playstyles.',
    icon: 'swords',
    gradient: 'from-purple-600 via-rose-500 to-amber-500',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    keywords: ['compare', 'player', 'stats', 'intelligence', 'head to head'],
  },
  {
    id: 'sports-quiz-arena',
    name: 'Sports Quiz Arena',
    category: 'sports_universe',
    description: 'Interactive solo sports trivia generated live by Google Gemini.',
    icon: 'zap',
    gradient: 'from-amber-500 via-orange-500 to-purple-600',
    surfaceTint: 'hover:border-amber-500/50',
    status: 'live',
    keywords: ['quiz', 'trivia', 'sports', 'arena', 'game'],
  },
  {
    id: 'global-sports-calendar',
    name: 'Global Sports Calendar',
    category: 'sports_universe',
    description: 'Upcoming fixtures across football, NBA, tennis, and cricket grouped by date.',
    icon: 'calendar',
    gradient: 'from-purple-500 via-pink-500 to-orange-400',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'live',
    keywords: ['calendar', 'fixtures', 'schedule', 'upcoming'],
  },
  {
    id: 'fan-universe-rooms',
    name: 'Fan Universe Rooms',
    category: 'sports_universe',
    description: 'Join or create live sports fan communities and matchday discussion hubs.',
    icon: 'users_round',
    gradient: 'from-pink-600 via-purple-600 to-indigo-500',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'live',
    keywords: ['fans', 'rooms', 'community', 'matchday'],
  },
  {
    id: 'football-intelligence',
    name: 'Football Intelligence',
    category: 'sports_universe',
    description: 'Deep ESPN standings, fixtures, goal-diff analysis & streaming AI tactical briefings.',
    icon: 'bar_chart',
    gradient: 'from-emerald-600 via-purple-600 to-pink-500',
    surfaceTint: 'hover:border-emerald-500/50',
    status: 'live',
    featured: true,
    recommended: true,
    keywords: ['football', 'intelligence', 'tactics', 'standings', 'epl', 'ucl', 'laliga'],
  },
  {
    id: 'watch-together',
    name: 'Watch Together & Watch Party',
    category: 'sports_universe',
    description: 'WebSocket-synced video watch rooms for uploaded clips with live reactions & chat.',
    icon: 'popcorn',
    gradient: 'from-amber-500 via-orange-500 to-rose-500',
    surfaceTint: 'hover:border-orange-500/50',
    status: 'live',
    keywords: ['watch', 'party', 'sync', 'stream', 'reactions'],
    integrationNote: 'Third-party copyrighted live TV broadcasts require separate broadcast licensing.',
  },

  // ==================== 7. AI UNIVERSE ====================
  {
    id: 'nexora-gemini',
    name: 'Google Gemini',
    category: 'ai_universe',
    description: 'Official integrated Google Gemini assistant for chat, multilingual Q&A, streaming & web search.',
    icon: 'sparkles',
    gradient: 'from-blue-600 via-indigo-500 to-purple-500',
    surfaceTint: 'hover:border-blue-500/50',
    status: 'live',
    featured: true,
    recommended: true,
    keywords: ['ai', 'gemini', 'chat', 'assistant', 'founder'],
  },
  {
    id: 'ai-twin',
    name: 'AI Twin',
    category: 'ai_universe',
    description: 'Brainstorm posts and replies grounded in your real profile bio and tone.',
    icon: 'bot',
    gradient: 'from-violet-600 via-purple-500 to-fuchsia-500',
    surfaceTint: 'hover:border-violet-500/50',
    status: 'live',
    keywords: ['twin', 'persona', 'voice', 'ai'],
  },
  {
    id: 'dream-builder',
    name: 'Dream Builder AI',
    category: 'ai_universe',
    description: 'Turn personal goals into clear, checkable 5-step roadmaps with Gemini.',
    icon: 'compass',
    gradient: 'from-fuchsia-600 via-pink-500 to-orange-400',
    surfaceTint: 'hover:border-fuchsia-500/50',
    status: 'live',
    recommended: true,
    keywords: ['dream', 'goals', 'roadmap', 'milestones'],
  },
  {
    id: 'life-assistant',
    name: 'AI Personal Assistant',
    category: 'ai_universe',
    description: 'Firestore-synced daily focus tasks, priorities & streaming AI productivity coaching.',
    icon: 'brain',
    gradient: 'from-purple-600 via-indigo-500 to-orange-400',
    surfaceTint: 'hover:border-indigo-500/50',
    status: 'live',
    featured: true,
    keywords: ['life', 'personal', 'assistant', 'planner', 'tasks', 'daily'],
  },
  {
    id: 'world-intelligence-radar',
    name: 'World Intelligence Radar',
    category: 'ai_universe',
    description: 'Live briefing combining trending NEXORA hashtags and verified sports headlines.',
    icon: 'radar',
    gradient: 'from-indigo-600 via-purple-600 to-pink-500',
    surfaceTint: 'hover:border-indigo-500/50',
    status: 'live',
    keywords: ['radar', 'trends', 'world', 'briefing', 'intelligence'],
  },

  // ==================== 8. FUTURE LAB ====================
  {
    id: 'global-connection-map',
    name: 'NEXORA World Map',
    category: 'future_lab',
    description: 'Interactive global map plotting real member cities from voluntary profile locations.',
    icon: 'map_pin',
    gradient: 'from-purple-600 via-pink-500 to-orange-500',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    featured: true,
    keywords: ['map', 'world', 'global', 'cities', 'locations'],
    integrationNote: 'Aggregates voluntary Firestore profile locations only (zero GPS tracking).',
  },
  {
    id: 'parallel-life',
    name: 'Parallel Life',
    category: 'future_lab',
    description: 'Simulate alternate 1-year, 5-year & 2040 life timelines and compare paths side by side.',
    icon: 'orbit',
    gradient: 'from-fuchsia-600 via-purple-600 to-orange-500',
    surfaceTint: 'hover:border-fuchsia-500/50',
    status: 'live',
    featured: true,
    recommended: true,
    keywords: ['parallel', 'life', 'timeline', 'simulator', 'what if', '2040'],
  },
  {
    id: 'memory-galaxy',
    name: 'Memory Galaxy',
    category: 'future_lab',
    description: 'Interactive 3D-projected constellation of your real posts, stories & Time Capsules.',
    icon: 'images',
    gradient: 'from-violet-700 via-fuchsia-600 to-amber-500',
    surfaceTint: 'hover:border-fuchsia-500/50',
    status: 'live',
    featured: true,
    keywords: ['memory', 'galaxy', '3d', 'constellation', 'archive'],
  },
  {
    id: 'nexora-metacity',
    name: 'NEXORA MetaCity',
    category: 'future_lab',
    description: '6 persistent city districts with live online counts, bulletin boards & feature portals.',
    icon: 'building',
    gradient: 'from-indigo-700 via-purple-600 to-pink-600',
    surfaceTint: 'hover:border-indigo-500/50',
    status: 'live',
    keywords: ['metacity', 'virtual', 'city', 'districts', '2040'],
  },
  {
    id: 'virtual-sports-arena',
    name: 'Virtual Sports Arena',
    category: 'future_lab',
    description: 'Live ESPN matchday stadium with WebSocket crowd reactions & real-time fan chants.',
    icon: 'tv',
    gradient: 'from-orange-600 via-pink-600 to-indigo-600',
    surfaceTint: 'hover:border-orange-500/50',
    status: 'live',
    keywords: ['stadium', 'arena', 'sports', 'live', 'fans'],
  },
  {
    id: 'emotion-rooms',
    name: 'Emotion Rooms',
    category: 'future_lab',
    description: 'Ambient mood spaces with gentle Firestore check-ins & Web Audio calm tones.',
    icon: 'heart_handshake',
    gradient: 'from-rose-500 via-pink-500 to-purple-500',
    surfaceTint: 'hover:border-rose-500/50',
    status: 'live',
    keywords: ['emotion', 'mood', 'rooms', 'audio', 'ambient'],
  },

  // ==================== 9. CREATOR UNIVERSE ====================
  {
    id: 'ai-creator-studio',
    name: 'Infinite AI Creator Studio',
    category: 'creator_universe',
    description: 'Generate hooks, hashtags, alt text, subtitles & inspect real post analytics.',
    icon: 'wand',
    gradient: 'from-purple-600 via-pink-500 to-orange-500',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'live',
    featured: true,
    keywords: ['creator', 'infinite', 'studio', 'captions', 'analytics'],
  },
  {
    id: 'creator-portfolio',
    name: 'Creator Portfolio',
    category: 'creator_universe',
    description: 'Showcase your best public photo, video, and reel posts in one clean grid.',
    icon: 'briefcase',
    gradient: 'from-fuchsia-600 via-purple-600 to-indigo-500',
    surfaceTint: 'hover:border-fuchsia-500/50',
    status: 'live',
    keywords: ['portfolio', 'showcase', 'gallery', 'work'],
  },
  {
    id: 'smart-post-scheduler',
    name: 'Smart Post Scheduler',
    category: 'creator_universe',
    description: 'Queue real Firestore draft posts with planned dates and publish anytime.',
    icon: 'calendar_clock',
    gradient: 'from-orange-500 via-amber-500 to-pink-500',
    surfaceTint: 'hover:border-amber-500/50',
    status: 'live',
    keywords: ['schedule', 'drafts', 'queue', 'publish'],
  },
  {
    id: 'world-story',
    name: 'World Story',
    category: 'creator_universe',
    description: 'Explore public 24h stories and location-tagged posts worldwide.',
    icon: 'globe',
    gradient: 'from-purple-600 via-pink-500 to-orange-400',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    keywords: ['world', 'stories', 'global', 'locations'],
  },
  {
    id: 'dual-creator',
    name: 'Dual Creator Studio',
    category: 'creator_universe',
    description: 'Side-by-side camera reaction & photo composite studio publishing directly to NEXORA.',
    icon: 'smile_plus',
    gradient: 'from-pink-600 via-orange-500 to-amber-500',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'live',
    featured: true,
    keywords: ['dual', 'camera', 'reaction', 'duet', 'studio'],
    integrationNote: 'Live camera + side-by-side canvas publish works on web; simultaneous front/rear streams require native Android CameraX.',
  },

  // ==================== 10. LEARNING UNIVERSE ====================
  {
    id: 'future-academy',
    name: 'NEXORA Future Academy',
    category: 'learning_universe',
    description: 'Generate focused micro-lessons and practice quizzes on any topic with Gemini.',
    icon: 'graduation_cap',
    gradient: 'from-purple-600 via-indigo-500 to-pink-500',
    surfaceTint: 'hover:border-purple-500/50',
    status: 'live',
    recommended: true,
    keywords: ['academy', 'learn', 'course', 'study', 'quiz', 'education'],
  },
  {
    id: 'social-missions',
    name: 'Social & Friend Missions',
    category: 'learning_universe',
    description: 'Track real personal milestones computed from your actual NEXORA account.',
    icon: 'target',
    gradient: 'from-amber-500 via-orange-500 to-pink-600',
    surfaceTint: 'hover:border-orange-500/50',
    status: 'live',
    keywords: ['missions', 'quests', 'goals', 'progress'],
  },
  {
    id: 'achievement-center',
    name: 'Achievement Center',
    category: 'learning_universe',
    description: 'Digital trophies and badges unlocked strictly from verified account activity.',
    icon: 'trophy',
    gradient: 'from-amber-500 via-yellow-500 to-orange-500',
    surfaceTint: 'hover:border-amber-500/50',
    status: 'live',
    keywords: ['badges', 'achievements', 'trophies', 'awards'],
  },
  {
    id: 'event-countdown',
    name: 'Global Event Universe',
    category: 'learning_universe',
    description: 'Live countdown timers for upcoming NEXORA events, workshops & meetups.',
    icon: 'timer',
    gradient: 'from-pink-600 via-orange-500 to-amber-400',
    surfaceTint: 'hover:border-pink-500/50',
    status: 'live',
    keywords: ['events', 'countdown', 'global', 'workshops'],
  },
  {
    id: 'live-quiz-battle',
    name: 'Multiplayer Quiz Battle',
    category: 'learning_universe',
    description: 'Real-time multi-account AI trivia rooms synced via Firestore with live scoreboards.',
    icon: 'zap',
    gradient: 'from-orange-600 via-rose-500 to-purple-600',
    surfaceTint: 'hover:border-orange-500/50',
    status: 'live',
    keywords: ['quiz', 'multiplayer', 'battle', 'trivia'],
  },
];

export const UNIVERSE_FEATURE_MAP: Record<string, UniverseFeature> = Object.fromEntries(
  UNIVERSE_FEATURES.map((f) => [f.id, f])
);

export const UNIVERSE_CATEGORY_MAP: Record<UniverseCategoryId, UniverseCategory> = Object.fromEntries(
  UNIVERSE_CATEGORIES.map((c) => [c.id, c])
) as Record<UniverseCategoryId, UniverseCategory>;
