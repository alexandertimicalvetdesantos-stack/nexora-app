import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Search,
  X,
  SlidersHorizontal,
  Star,
  Clock,
  Sparkles,
  ArrowDownAZ,
  ArrowUpZA,
  LayoutGrid,
  Sun,
  Moon,
  Orbit,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  UNIVERSE_CATEGORIES,
  UNIVERSE_CATEGORY_MAP,
  UNIVERSE_FEATURES,
  UNIVERSE_FEATURE_MAP,
  type UniverseCategoryId,
} from '../../data/universeCatalog';
import { useNexora } from '../../context/NexoraContext';
import { UniverseFeatureCard, UniverseIcon } from './UniverseFeatureCard';
import { UniverseFeatureScreenRouter } from './UniverseFeatureScreens';
import type { PostDoc } from '../../types';

type UniverseThemeId = 'cosmic' | 'aurora' | 'sunset' | 'minimal';
type ViewFilter = 'all' | 'favorites' | 'recent' | 'recommended' | 'live' | 'prototype' | 'coming_soon';
type SortMode = 'default' | 'az' | 'za';
type DensityMode = 'comfortable' | 'compact';

interface UniversePrefs {
  favorites: string[];
  recent: string[];
  tracked: string[];
  theme: UniverseThemeId;
  density: DensityMode;
}

const DEFAULT_PREFS: UniversePrefs = {
  favorites: ['live-score-center', 'score-prediction', 'nexora-chatgpt', 'friendship-galaxy'],
  recent: [],
  tracked: [],
  theme: 'cosmic',
  density: 'comfortable',
};

const HERO_THEMES: Record<
  UniverseThemeId,
  { label: string; bg: string; swatch: string; darkText?: boolean }
> = {
  cosmic: {
    label: 'Cosmic',
    bg: 'bg-gradient-to-br from-[#2E1065] via-[#6D28D9] to-[#DB2777]',
    swatch: 'from-purple-700 via-fuchsia-600 to-pink-500',
  },
  aurora: {
    label: 'Aurora',
    bg: 'bg-gradient-to-br from-[#1E1B4B] via-[#7C3AED] to-[#F97316]',
    swatch: 'from-indigo-800 via-purple-600 to-orange-500',
  },
  sunset: {
    label: 'Sunset',
    bg: 'bg-gradient-to-br from-[#9D174D] via-[#EC4899] to-[#F97316]',
    swatch: 'from-rose-700 via-pink-500 to-orange-500',
  },
  minimal: {
    label: 'Minimal',
    bg: 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800',
    swatch: 'from-zinc-200 via-zinc-300 to-zinc-400',
    darkText: true,
  },
};

export interface NexoraUniverseViewProps {
  activeFeatureId: string | null;
  onSelectFeature: (featureId: string | null) => void;
  onExitUniverse: () => void;
  onOpenProfile: (uid: string) => void;
  onStartChat: (uid: string) => void;
  onOpenConversation: (convId: string) => void;
  onSharePostToMessage: (post: PostDoc) => void;
  onOpenSettings: () => void;
}

export function NexoraUniverseView({
  activeFeatureId,
  onSelectFeature,
  onExitUniverse,
  onOpenProfile,
  onStartChat,
  onOpenConversation,
  onSharePostToMessage,
  onOpenSettings,
}: NexoraUniverseViewProps) {
  const { user, darkMode, toggleDarkMode, showToast } = useNexora();
  const prefsKey = `nexora_universe_prefs_${user?.uid || 'guest'}`;

  const [prefs, setPrefs] = useState<UniversePrefs>(() => {
    try {
      const raw = localStorage.getItem(prefsKey);
      if (!raw) return DEFAULT_PREFS;
      const parsed = JSON.parse(raw) as Partial<UniversePrefs>;
      return {
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : DEFAULT_PREFS.favorites,
        recent: Array.isArray(parsed.recent) ? parsed.recent : [],
        tracked: Array.isArray(parsed.tracked) ? parsed.tracked : [],
        theme: parsed.theme && parsed.theme in HERO_THEMES ? parsed.theme : 'cosmic',
        density: parsed.density === 'compact' ? 'compact' : 'comfortable',
      };
    } catch {
      return DEFAULT_PREFS;
    }
  });

  // Reload prefs if user UID changes
  useEffect(() => {
    try {
      const raw = localStorage.getItem(prefsKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UniversePrefs>;
        setPrefs({
          favorites: Array.isArray(parsed.favorites) ? parsed.favorites : DEFAULT_PREFS.favorites,
          recent: Array.isArray(parsed.recent) ? parsed.recent : [],
          tracked: Array.isArray(parsed.tracked) ? parsed.tracked : [],
          theme: parsed.theme && parsed.theme in HERO_THEMES ? parsed.theme : 'cosmic',
          density: parsed.density === 'compact' ? 'compact' : 'comfortable',
        });
      }
    } catch {
      // ignore storage errors
    }
  }, [prefsKey]);

  const updatePrefs = (updater: (prev: UniversePrefs) => UniversePrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(prefsKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  // Preserved dashboard filter & scroll state
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<UniverseCategoryId | 'all'>('all');
  const [viewFilter, setViewFilter] = useState<ViewFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const savedScrollTopRef = useRef<number>(0);

  // Restore saved dashboard scroll position whenever returning from a feature screen
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (!activeFeatureId) {
      requestAnimationFrame(() => {
        el.scrollTop = savedScrollTopRef.current;
      });
    } else {
      el.scrollTop = 0;
    }
  }, [activeFeatureId]);

  // Track recently opened features automatically
  useEffect(() => {
    if (!activeFeatureId || !UNIVERSE_FEATURE_MAP[activeFeatureId]) return;
    updatePrefs((prev) => {
      const deduped = [activeFeatureId, ...prev.recent.filter((id) => id !== activeFeatureId)].slice(0, 8);
      if (prev.recent[0] === activeFeatureId && prev.recent.length === deduped.length) return prev;
      return { ...prev, recent: deduped };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFeatureId]);

  const handleOpenFeature = (featureId: string) => {
    if (!activeFeatureId && scrollContainerRef.current) {
      savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
    }
    onSelectFeature(featureId);
  };

  const handleToggleFavorite = (featureId: string) => {
    const feat = UNIVERSE_FEATURE_MAP[featureId];
    const exists = prefs.favorites.includes(featureId);
    updatePrefs((prev) => ({
      ...prev,
      favorites: exists
        ? prev.favorites.filter((id) => id !== featureId)
        : [featureId, ...prev.favorites],
    }));
    if (feat) {
      showToast(
        exists ? `Removed ${feat.name} from Favorites.` : `Added ${feat.name} to Favorites.`,
        'info'
      );
    }
  };

  const handleMoveFavorite = (index: number, delta: -1 | 1) => {
    updatePrefs((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.favorites.length) return prev;
      const copy = [...prev.favorites];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return { ...prev, favorites: copy };
    });
  };

  const handleToggleTrack = (featureId: string) => {
    const feat = UNIVERSE_FEATURE_MAP[featureId];
    const exists = prefs.tracked.includes(featureId);
    updatePrefs((prev) => ({
      ...prev,
      tracked: exists
        ? prev.tracked.filter((id) => id !== featureId)
        : [...prev.tracked, featureId],
    }));
    if (feat) {
      showToast(
        exists ? `Removed ${feat.name} from watchlist.` : `Tracking ${feat.name} release.`,
        'success'
      );
    }
  };

  const activeFeature = activeFeatureId ? UNIVERSE_FEATURE_MAP[activeFeatureId] || null : null;

  const favoriteFeatures = useMemo(
    () => prefs.favorites.map((id) => UNIVERSE_FEATURE_MAP[id]).filter(Boolean),
    [prefs.favorites]
  );

  const recentFeatures = useMemo(
    () => prefs.recent.map((id) => UNIVERSE_FEATURE_MAP[id]).filter(Boolean),
    [prefs.recent]
  );

  const featuredFeatures = useMemo(() => UNIVERSE_FEATURES.filter((f) => f.featured), []);

  const filteredFeatures = useMemo(() => {
    const term = search.trim().toLowerCase();
    let list = UNIVERSE_FEATURES.filter((f) => {
      if (selectedCategory !== 'all' && f.category !== selectedCategory) return false;
      if (viewFilter === 'favorites' && !prefs.favorites.includes(f.id)) return false;
      if (viewFilter === 'recent' && !prefs.recent.includes(f.id)) return false;
      if (viewFilter === 'recommended' && !f.recommended) return false;
      if (viewFilter === 'live' && f.status !== 'live') return false;
      if (viewFilter === 'prototype' && f.status !== 'prototype') return false;
      if (viewFilter === 'coming_soon' && f.status !== 'coming_soon') return false;
      if (!term) return true;
      const cat = UNIVERSE_CATEGORY_MAP[f.category];
      return (
        f.name.toLowerCase().includes(term) ||
        f.description.toLowerCase().includes(term) ||
        cat.label.toLowerCase().includes(term) ||
        f.keywords.some((k) => k.toLowerCase().includes(term))
      );
    });

    if (viewFilter === 'favorites' && sortMode === 'default') {
      const order = new Map(prefs.favorites.map((id, i) => [id, i]));
      list = [...list].sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
    } else if (viewFilter === 'recent' && sortMode === 'default') {
      const order = new Map(prefs.recent.map((id, i) => [id, i]));
      list = [...list].sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
    } else if (sortMode === 'az') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortMode === 'za') {
      list = [...list].sort((a, b) => b.name.localeCompare(a.name));
    }
    return list;
  }, [search, selectedCategory, viewFilter, sortMode, prefs.favorites, prefs.recent]);

  const isDefaultBrowse =
    !search.trim() && selectedCategory === 'all' && viewFilter === 'all' && sortMode === 'default';

  const liveCount = useMemo(
    () => UNIVERSE_FEATURES.filter((f) => f.status === 'live').length,
    []
  );
  const protoCount = useMemo(
    () => UNIVERSE_FEATURES.filter((f) => f.status === 'prototype').length,
    []
  );

  const heroTheme = HERO_THEMES[prefs.theme];
  const isCompact = prefs.density === 'compact';
  const gridClass = isCompact
    ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3'
    : 'grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4';

  const cycleSort = () => {
    setSortMode((prev) => (prev === 'default' ? 'az' : prev === 'az' ? 'za' : 'default'));
  };

  return (
    <div className="fixed inset-0 z-40 bg-zinc-50 dark:bg-[#0B0D14] text-zinc-950 dark:text-zinc-100 flex flex-col">
      {/* Top Sticky Bar */}
      <header className="shrink-0 h-14 sm:h-16 px-4 sm:px-6 bg-white/90 dark:bg-[#0F121D]/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (activeFeature) {
                onSelectFeature(null);
              } else {
                onExitUniverse();
              }
            }}
            aria-label={activeFeature ? 'Back to Universe Dashboard' : 'Exit NEXORA Universe'}
            className="min-h-[42px] min-w-[42px] px-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center gap-1.5 text-zinc-700 dark:text-zinc-200 font-semibold text-xs transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="hidden sm:inline">{activeFeature ? 'Universe' : 'Back'}</span>
          </button>

          {activeFeature ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg bg-gradient-to-br ${activeFeature.gradient} text-white flex items-center justify-center shrink-0`}
              >
                <UniverseIcon name={activeFeature.icon} className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display font-bold text-sm sm:text-base truncate leading-tight">
                  {activeFeature.name}
                </h1>
                <p className="text-[11px] text-zinc-500 truncate leading-tight">
                  {UNIVERSE_CATEGORY_MAP[activeFeature.category].label}
                  {' · '}
                  {activeFeature.status === 'live'
                    ? 'Live'
                    : activeFeature.status === 'prototype'
                    ? 'Prototype'
                    : 'Coming Soon'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl nexora-gradient text-white flex items-center justify-center shadow-sm shrink-0">
                <Orbit className="w-4 h-4" />
              </span>
              <div className="min-w-0 leading-none">
                <span className="font-display font-extrabold text-sm sm:text-base tracking-tight nexora-gradient-text block truncate">
                  NEXORA UNIVERSE
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeFeature ? (
            <button
              type="button"
              onClick={() => handleToggleFavorite(activeFeature.id)}
              aria-label={
                prefs.favorites.includes(activeFeature.id)
                  ? `Remove ${activeFeature.name} from favorites`
                  : `Add ${activeFeature.name} to favorites`
              }
              className="min-h-[42px] px-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-300"
            >
              <Star
                className={`w-4 h-4 ${
                  prefs.favorites.includes(activeFeature.id)
                    ? 'fill-amber-400 text-amber-500'
                    : 'text-zinc-400'
                }`}
              />
              <span className="hidden sm:inline">
                {prefs.favorites.includes(activeFeature.id) ? 'Favorited' : 'Favorite'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCustomizeOpen((v) => !v)}
              aria-expanded={customizeOpen}
              aria-label="Customize Universe appearance"
              className={`min-h-[42px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                customizeOpen
                  ? 'bg-purple-600 text-white'
                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden sm:inline">Customize</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label="Toggle Light/Dark theme"
            className="min-h-[42px] min-w-[42px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-300"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onExitUniverse}
            aria-label="Close Universe"
            className="min-h-[42px] min-w-[42px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Scrollable Content */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
        <AnimatePresence mode="wait" initial={false}>
          {activeFeature ? (
            <motion.div
              key={`feature-${activeFeature.id}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-20"
            >
              <UniverseFeatureScreenRouter
                feature={activeFeature}
                isTracked={prefs.tracked.includes(activeFeature.id)}
                onToggleTrack={handleToggleTrack}
                onBack={() => onSelectFeature(null)}
                onOpenFeature={handleOpenFeature}
                onOpenProfile={onOpenProfile}
                onStartChat={onStartChat}
                onOpenConversation={onOpenConversation}
                onSharePostToMessage={onSharePostToMessage}
                onOpenSettings={onOpenSettings}
              />
            </motion.div>
          ) : (
            <motion.div
              key="universe-dashboard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-20 space-y-7"
            >
              {/* Appearance Customizer Panel */}
              <AnimatePresence>
                {customizeOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-2">
                        <p className="text-xs font-display font-bold text-zinc-900 dark:text-white">
                          Dashboard Theme
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {(Object.keys(HERO_THEMES) as UniverseThemeId[]).map((tid) => (
                            <button
                              key={tid}
                              type="button"
                              onClick={() => updatePrefs((p) => ({ ...p, theme: tid }))}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-colors ${
                                prefs.theme === tid
                                  ? 'border-purple-500 bg-purple-500/10 text-purple-700 dark:text-purple-300'
                                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <span
                                className={`w-3.5 h-3.5 rounded-full bg-gradient-to-br ${HERO_THEMES[tid].swatch}`}
                              />
                              {HERO_THEMES[tid].label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-display font-bold text-zinc-900 dark:text-white">
                          Card Grid Density
                        </p>
                        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
                          {(['comfortable', 'compact'] as const).map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => updatePrefs((p) => ({ ...p, density: d }))}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                                prefs.density === d
                                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                                  : 'text-zinc-500'
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Futuristic Hero Header */}
              <section
                className={`relative rounded-3xl overflow-hidden ${heroTheme.bg} ${
                  heroTheme.darkText ? 'text-zinc-950 dark:text-white' : 'text-white'
                } p-6 sm:p-8 lg:p-10 shadow-xl shadow-purple-900/10`}
              >
                {!heroTheme.darkText && (
                  <>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-orange-400/25 blur-3xl"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-fuchsia-500/25 blur-3xl"
                    />
                  </>
                )}

                <div className="relative z-10 max-w-2xl space-y-4">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        heroTheme.darkText
                          ? 'nexora-gradient text-white'
                          : 'bg-white/15 backdrop-blur-sm border border-white/20 text-white'
                      }`}
                    >
                      <Orbit className="w-5 h-5" />
                    </span>
                    <span className="font-display font-extrabold text-xs tracking-[0.18em] uppercase opacity-90">
                      NEXORA UNIVERSE · 2040
                    </span>
                  </div>

                  <div>
                    <h1 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl tracking-tight leading-[1.08]">
                      Explore Your Universe.
                    </h1>
                    <p
                      className={`mt-2 text-sm sm:text-base font-medium ${
                        heroTheme.darkText ? 'text-zinc-600 dark:text-zinc-400' : 'text-white/85'
                      }`}
                    >
                      One Place. Endless Experiences.
                    </p>
                  </div>

                  {/* Clean unboxed inline stats */}
                  <p
                    className={`text-xs font-mono tabular-nums ${
                      heroTheme.darkText ? 'text-zinc-500' : 'text-white/75'
                    }`}
                  >
                    {UNIVERSE_CATEGORIES.length} worlds · {liveCount} live · {protoCount} prototypes · {UNIVERSE_FEATURES.length - liveCount - protoCount} coming soon
                  </p>

                  {/* Search Input */}
                  <div className="relative pt-1 max-w-xl">
                    <Search
                      className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 mt-0.5 ${
                        heroTheme.darkText ? 'text-zinc-400' : 'text-white/75'
                      }`}
                    />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search Universe features, categories, tools..."
                      aria-label="Search Universe features"
                      className={`w-full pl-11 pr-10 py-3.5 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-white/60 transition-colors ${
                        heroTheme.darkText
                          ? 'bg-zinc-100 dark:bg-zinc-900 text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:ring-purple-500'
                          : 'bg-white/15 backdrop-blur-md border border-white/25 text-white placeholder:text-white/70'
                      }`}
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="Clear search"
                        className={`absolute right-3 top-1/2 -translate-y-1/2 mt-0.5 p-1.5 rounded-lg ${
                          heroTheme.darkText
                            ? 'text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                            : 'text-white/80 hover:bg-white/15'
                        }`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* Filter & Sort Controls */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-[#131622] overflow-x-auto no-scrollbar max-w-full">
                    {(
                      [
                        ['all', 'All'],
                        ['favorites', `Favorites (${favoriteFeatures.length})`],
                        ['recent', `Recent (${recentFeatures.length})`],
                        ['recommended', 'Recommended'],
                        ['live', 'Live Now'],
                        ['prototype', 'Prototypes'],
                        ['coming_soon', 'Coming Soon'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setViewFilter(id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                          viewFilter === id
                            ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={cycleSort}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-purple-500/50 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {sortMode === 'az' ? (
                      <>
                        <ArrowDownAZ className="w-4 h-4 text-purple-500" /> A → Z
                      </>
                    ) : sortMode === 'za' ? (
                      <>
                        <ArrowUpZA className="w-4 h-4 text-purple-500" /> Z → A
                      </>
                    ) : (
                      <>
                        <LayoutGrid className="w-4 h-4 text-zinc-400" /> By Category
                      </>
                    )}
                  </button>
                </div>

                {/* Category Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                      selectedCategory === 'all'
                        ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950'
                        : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    All Worlds
                  </button>
                  {UNIVERSE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                        selectedCategory === cat.id
                          ? 'nexora-gradient text-white shadow-sm'
                          : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Default Curated Overview: Favorites (reorderable), Recently Used, Featured, then all 7 Categories */}
              {isDefaultBrowse ? (
                <div className="space-y-9">
                  {/* Pinned Favorites with Reorder Controls */}
                  {favoriteFeatures.length > 0 && (
                    <section className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                          <h2 className="font-display font-bold text-base sm:text-lg">Favorite Shortcuts</h2>
                        </div>
                        <span className="text-xs text-zinc-500">Use arrows to reorder</span>
                      </div>
                      <div className={gridClass}>
                        {favoriteFeatures.map((feat, idx) => (
                          <UniverseFeatureCard
                            key={`fav-${feat.id}`}
                            feature={feat}
                            isFavorite
                            compact={isCompact}
                            showCategoryLabel
                            onOpen={handleOpenFeature}
                            onToggleFavorite={handleToggleFavorite}
                            reorderControls={{
                              canMovePrev: idx > 0,
                              canMoveNext: idx < favoriteFeatures.length - 1,
                              onMovePrev: () => handleMoveFavorite(idx, -1),
                              onMoveNext: () => handleMoveFavorite(idx, 1),
                            }}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Recently Used */}
                  {recentFeatures.length > 0 && (
                    <section className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-purple-500" />
                          <h2 className="font-display font-bold text-base sm:text-lg">Recently Used</h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => updatePrefs((p) => ({ ...p, recent: [] }))}
                          className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                        >
                          Clear
                        </button>
                      </div>
                      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                        {recentFeatures.map((feat) => (
                          <button
                            key={`rec-${feat.id}`}
                            type="button"
                            onClick={() => handleOpenFeature(feat.id)}
                            className="shrink-0 w-44 rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 hover:border-purple-500/50 p-3 flex items-center gap-3 text-left transition-colors"
                          >
                            <div
                              className={`w-9 h-9 rounded-xl bg-gradient-to-br ${feat.gradient} text-white flex items-center justify-center shrink-0`}
                            >
                              <UniverseIcon name={feat.icon} className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-display font-bold truncate">{feat.name}</p>
                              <p className="text-[10px] text-zinc-500 truncate">
                                {UNIVERSE_CATEGORY_MAP[feat.category].shortLabel}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Featured Spotlight */}
                  <section className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-pink-500" />
                      <h2 className="font-display font-bold text-base sm:text-lg">Featured Experiences</h2>
                    </div>
                    <div className={gridClass}>
                      {featuredFeatures.map((feat) => (
                        <UniverseFeatureCard
                          key={`featured-${feat.id}`}
                          feature={feat}
                          isFavorite={prefs.favorites.includes(feat.id)}
                          compact={isCompact}
                          showCategoryLabel
                          onOpen={handleOpenFeature}
                          onToggleFavorite={handleToggleFavorite}
                        />
                      ))}
                    </div>
                  </section>

                  {/* All 7 Organized Categories */}
                  {UNIVERSE_CATEGORIES.map((cat) => {
                    const items = UNIVERSE_FEATURES.filter((f) => f.category === cat.id);
                    const catLive = items.filter((i) => i.status === 'live').length;
                    return (
                      <section key={cat.id} className="space-y-3.5">
                        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1 border-b border-zinc-200/80 dark:border-zinc-800 pb-2.5">
                          <div>
                            <h2 className="font-display font-extrabold text-lg sm:text-xl tracking-tight">
                              {cat.label}
                            </h2>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">{cat.description}</p>
                          </div>
                          <span className="text-xs font-mono text-zinc-400 tabular-nums shrink-0">
                            {catLive}/{items.length} live
                          </span>
                        </div>
                        <div className={gridClass}>
                          {items.map((feat) => (
                            <UniverseFeatureCard
                              key={feat.id}
                              feature={feat}
                              isFavorite={prefs.favorites.includes(feat.id)}
                              compact={isCompact}
                              onOpen={handleOpenFeature}
                              onToggleFavorite={handleToggleFavorite}
                            />
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              ) : (
                /* Filtered / Searched / Sorted View */
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-zinc-500">
                      Showing <span className="font-mono font-bold text-zinc-900 dark:text-white tabular-nums">{filteredFeatures.length}</span>{' '}
                      {filteredFeatures.length === 1 ? 'feature' : 'features'}
                      {selectedCategory !== 'all' ? ` in ${UNIVERSE_CATEGORY_MAP[selectedCategory].label}` : ''}
                      {search.trim() ? ` matching “${search.trim()}”` : ''}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setSelectedCategory('all');
                        setViewFilter('all');
                        setSortMode('default');
                      }}
                      className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                    >
                      Reset filters
                    </button>
                  </div>

                  {filteredFeatures.length === 0 ? (
                    <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-12 text-center space-y-2">
                      <p className="font-display font-bold text-base">No matching features found</p>
                      <p className="text-xs text-zinc-500">
                        Try another keyword, switch categories, or reset your active filters.
                      </p>
                    </div>
                  ) : (
                    <div className={gridClass}>
                      {filteredFeatures.map((feat, idx) => (
                        <UniverseFeatureCard
                          key={feat.id}
                          feature={feat}
                          isFavorite={prefs.favorites.includes(feat.id)}
                          compact={isCompact}
                          showCategoryLabel={selectedCategory === 'all'}
                          onOpen={handleOpenFeature}
                          onToggleFavorite={handleToggleFavorite}
                          reorderControls={
                            viewFilter === 'favorites' && sortMode === 'default' && !search.trim() && selectedCategory === 'all'
                              ? {
                                  canMovePrev: idx > 0,
                                  canMoveNext: idx < filteredFeatures.length - 1,
                                  onMovePrev: () => handleMoveFavorite(idx, -1),
                                  onMoveNext: () => handleMoveFavorite(idx, 1),
                                }
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
