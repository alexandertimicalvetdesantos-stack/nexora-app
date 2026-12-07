import { ArrowLeft, Bell, BellOff, Clock, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import {
  UNIVERSE_CATEGORY_MAP,
  UNIVERSE_FEATURES,
  type UniverseFeature,
} from '../../data/universeCatalog';
import { UniverseIcon } from './UniverseFeatureCard';

interface UniverseComingSoonProps {
  feature: UniverseFeature;
  isTracked: boolean;
  onToggleTrack: (featureId: string) => void;
  onBack: () => void;
  onOpenFeature: (featureId: string) => void;
}

export function UniverseComingSoon({
  feature,
  isTracked,
  onToggleTrack,
  onBack,
  onOpenFeature,
}: UniverseComingSoonProps) {
  const category = UNIVERSE_CATEGORY_MAP[feature.category];
  const relatedLive = UNIVERSE_FEATURES.filter(
    (f) => f.category === feature.category && f.status === 'live' && f.id !== feature.id
  ).slice(0, 3);

  return (
    <div className="max-w-2xl mx-auto w-full space-y-6">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-sm">
        <div className={`h-2 w-full bg-gradient-to-r ${feature.gradient}`} />
        <div className="p-6 sm:p-8 text-center">
          <div
            className={`w-16 h-16 rounded-2xl mx-auto bg-gradient-to-br ${feature.gradient} text-white flex items-center justify-center shadow-lg shadow-purple-600/20 mb-5`}
          >
            <UniverseIcon name={feature.icon} className="w-8 h-8" />
          </div>

          <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 flex items-center justify-center gap-1.5">
            <span>{category.label}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400">
              <Clock className="w-3.5 h-3.5" /> Coming Soon
            </span>
          </p>

          <h2 className="mt-2 font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-zinc-950 dark:text-white">
            {feature.name}
          </h2>
          <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
            {feature.description} This experience is currently in active development and is not yet available.
          </p>

          {feature.comingSoonDetails && feature.comingSoonDetails.length > 0 && (
            <div className="mt-6 text-left rounded-2xl bg-zinc-50 dark:bg-[#0F121D] border border-zinc-200/80 dark:border-zinc-800 p-4 sm:p-5">
              <h3 className="text-xs font-display font-bold text-zinc-900 dark:text-white mb-3">
                Planned Capabilities
              </h3>
              <ul className="space-y-2.5">
                {feature.comingSoonDetails.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onToggleTrack(feature.id)}
              className={`w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-display font-semibold flex items-center justify-center gap-2 transition-colors ${
                isTracked
                  ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950'
                  : 'nexora-gradient text-white shadow-md shadow-purple-600/20 hover:opacity-95'
              }`}
            >
              {isTracked ? (
                <>
                  <BellOff className="w-4 h-4" /> Saved to Watchlist
                </>
              ) : (
                <>
                  <Bell className="w-4 h-4" /> Track Release
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onBack}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center gap-2 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Universe
            </button>
          </div>
        </div>
      </div>

      {relatedLive.length > 0 && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5">
          <h3 className="text-xs font-display font-bold text-zinc-900 dark:text-white mb-3">
            Available Now in {category.label}
          </h3>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {relatedLive.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onOpenFeature(rel.id)}
                className="w-full py-3 first:pt-1 last:pb-1 flex items-center gap-3 text-left group"
              >
                <div
                  className={`w-9 h-9 rounded-xl bg-gradient-to-br ${rel.gradient} text-white flex items-center justify-center shrink-0`}
                >
                  <UniverseIcon name={rel.icon} className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors truncate">
                    {rel.name}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{rel.description}</p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-purple-500 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
