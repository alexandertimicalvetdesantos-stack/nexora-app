import {
  Sparkles,
  Bot,
  Compass,
  Wand2,
  Dna,
  HeartHandshake,
  Network,
  ShieldCheck,
  Images,
  Film,
  Tv,
  Music2,
  Popcorn,
  Radio,
  Orbit,
  History,
  Hourglass,
  BadgeCheck,
  Fingerprint,
  Layers,
  SmilePlus,
  Globe2,
  Briefcase,
  CalendarClock,
  Target,
  Zap,
  Timer,
  Flame,
  Trophy,
  Send,
  FolderHeart,
  BookOpen,
  UsersRound,
  Languages,
  Mic,
  PhoneCall,
  MonitorUp,
  Newspaper,
  BarChart3,
  Swords,
  GraduationCap,
  Brain,
  Radar,
  ShieldAlert,
  MapPin,
  Building2,
  Calendar,
  MessageSquareText,
  Home,
  Search,
  Star,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  UNIVERSE_CATEGORY_MAP,
  type UniverseFeature,
  type UniverseIconName,
} from '../../data/universeCatalog';

export function UniverseIcon({
  name,
  className = 'w-5 h-5',
}: {
  name: UniverseIconName;
  className?: string;
}) {
  switch (name) {
    case 'sparkles': return <Sparkles className={className} />;
    case 'bot': return <Bot className={className} />;
    case 'compass': return <Compass className={className} />;
    case 'wand': return <Wand2 className={className} />;
    case 'dna': return <Dna className={className} />;
    case 'heart_handshake': return <HeartHandshake className={className} />;
    case 'network': return <Network className={className} />;
    case 'shield_check': return <ShieldCheck className={className} />;
    case 'images': return <Images className={className} />;
    case 'film': return <Film className={className} />;
    case 'tv': return <Tv className={className} />;
    case 'music': return <Music2 className={className} />;
    case 'popcorn': return <Popcorn className={className} />;
    case 'radio': return <Radio className={className} />;
    case 'orbit': return <Orbit className={className} />;
    case 'history': return <History className={className} />;
    case 'hourglass': return <Hourglass className={className} />;
    case 'passport': return <BadgeCheck className={className} />;
    case 'fingerprint': return <Fingerprint className={className} />;
    case 'layers': return <Layers className={className} />;
    case 'smile_plus': return <SmilePlus className={className} />;
    case 'globe': return <Globe2 className={className} />;
    case 'briefcase': return <Briefcase className={className} />;
    case 'calendar_clock': return <CalendarClock className={className} />;
    case 'target': return <Target className={className} />;
    case 'zap': return <Zap className={className} />;
    case 'timer': return <Timer className={className} />;
    case 'flame': return <Flame className={className} />;
    case 'trophy': return <Trophy className={className} />;
    case 'send': return <Send className={className} />;
    case 'folder_heart': return <FolderHeart className={className} />;
    case 'book_open': return <BookOpen className={className} />;
    case 'users_round': return <UsersRound className={className} />;
    case 'languages': return <Languages className={className} />;
    case 'mic': return <Mic className={className} />;
    case 'phone_call': return <PhoneCall className={className} />;
    case 'monitor_up': return <MonitorUp className={className} />;
    case 'newspaper': return <Newspaper className={className} />;
    case 'bar_chart': return <BarChart3 className={className} />;
    case 'swords': return <Swords className={className} />;
    case 'graduation_cap': return <GraduationCap className={className} />;
    case 'brain': return <Brain className={className} />;
    case 'radar': return <Radar className={className} />;
    case 'shield_alert': return <ShieldAlert className={className} />;
    case 'map_pin': return <MapPin className={className} />;
    case 'building': return <Building2 className={className} />;
    case 'calendar': return <Calendar className={className} />;
    case 'message_square': return <MessageSquareText className={className} />;
    case 'home': return <Home className={className} />;
    case 'search': return <Search className={className} />;
  }
}

interface UniverseFeatureCardProps {
  feature: UniverseFeature;
  isFavorite: boolean;
  onOpen: (featureId: string) => void;
  onToggleFavorite: (featureId: string) => void;
  compact?: boolean;
  showCategoryLabel?: boolean;
  reorderControls?: {
    canMovePrev: boolean;
    canMoveNext: boolean;
    onMovePrev: () => void;
    onMoveNext: () => void;
  };
}

export function UniverseFeatureCard({
  feature,
  isFavorite,
  onOpen,
  onToggleFavorite,
  compact = false,
  showCategoryLabel = false,
  reorderControls,
}: UniverseFeatureCardProps) {
  const category = UNIVERSE_CATEGORY_MAP[feature.category];
  const isComingSoon = feature.status === 'coming_soon';
  const isPrototype = feature.status === 'prototype';

  const statusLabel = isComingSoon ? 'Coming Soon' : isPrototype ? 'Prototype' : 'Live';
  const statusClass = isComingSoon
    ? 'text-zinc-400 dark:text-zinc-500 font-medium'
    : isPrototype
    ? 'text-orange-600 dark:text-orange-400 font-semibold'
    : 'text-purple-600 dark:text-purple-400 font-semibold';

  return (
    <div
      className={`group relative rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200/90 dark:border-zinc-800/90 ${feature.surfaceTint} transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-purple-600/12 flex flex-col overflow-hidden`}
    >
      {/* Subtle top gradient accent hairline */}
      <div
        className={`h-1 w-full bg-gradient-to-r ${feature.gradient} ${
          isComingSoon ? 'opacity-40' : isPrototype ? 'opacity-75' : 'opacity-90 group-hover:opacity-100'
        } transition-opacity`}
      />

      <div className={`${compact ? 'p-3.5' : 'p-4 sm:p-5'} flex-1 flex flex-col`}>
        {/* Top row: Icon + Favorite / Reorder controls */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <button
            type="button"
            onClick={() => onOpen(feature.id)}
            aria-label={`Open ${feature.name}`}
            className={`${
              compact ? 'w-10 h-10 rounded-xl' : 'w-11 h-11 rounded-xl'
            } bg-gradient-to-br ${feature.gradient} text-white flex items-center justify-center shadow-md shadow-purple-600/15 shrink-0 ${
              isComingSoon ? 'opacity-75 saturate-75' : ''
            } group-hover:scale-105 group-hover:-rotate-2 transition-transform`}
          >
            <UniverseIcon name={feature.icon} className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
          </button>

          <div className="flex items-center gap-0.5 -mr-1.5 -mt-1">
            {reorderControls && (
              <>
                <button
                  type="button"
                  disabled={!reorderControls.canMovePrev}
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderControls.onMovePrev();
                  }}
                  aria-label={`Move ${feature.name} earlier`}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!reorderControls.canMoveNext}
                  onClick={(e) => {
                    e.stopPropagation();
                    reorderControls.onMoveNext();
                  }}
                  aria-label={`Move ${feature.name} later`}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(feature.id);
              }}
              aria-label={isFavorite ? `Remove ${feature.name} from favorites` : `Add ${feature.name} to favorites`}
              aria-pressed={isFavorite}
              className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                isFavorite
                  ? 'text-amber-500 hover:bg-amber-500/10'
                  : 'text-zinc-300 dark:text-zinc-600 hover:text-amber-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Star className={`w-4 h-4 ${isFavorite ? 'fill-amber-400 text-amber-500' : ''}`} />
            </button>
          </div>
        </div>

        {/* Clickable title + description body */}
        <button
          type="button"
          onClick={() => onOpen(feature.id)}
          className="text-left flex-1 flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 rounded-lg"
        >
          <h3
            className={`font-display font-bold tracking-tight text-zinc-950 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors ${
              compact ? 'text-[13px] leading-snug' : 'text-[15px] leading-snug'
            }`}
          >
            {feature.name}
          </h3>
          <p
            className={`mt-1 text-zinc-600 dark:text-zinc-400 flex-1 ${
              compact ? 'text-[11px] leading-relaxed line-clamp-2' : 'text-xs leading-relaxed line-clamp-2'
            }`}
          >
            {feature.description}
          </p>

          {/* Clean unboxed inline metadata footer (no static pill chips) */}
          <div className="mt-3 pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-[11px]">
            <span className="flex items-center gap-1.5 truncate text-zinc-500 dark:text-zinc-400">
              {showCategoryLabel && (
                <>
                  <span className="truncate">{category.shortLabel}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className={statusClass}>{statusLabel}</span>
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-purple-600 dark:group-hover:text-purple-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
          </div>
        </button>
      </div>
    </div>
  );
}
