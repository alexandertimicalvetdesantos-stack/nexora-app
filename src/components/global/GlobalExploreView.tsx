import React, { Suspense, lazy, useState } from 'react';
import type { Profile } from '../../types';
import type { FocusCoords } from './GoogleMapsModule';
import {
  AirQualityModule,
  EarthAlertsModule,
  ExploreWorldModule,
  LiveLocationModule,
  SunriseSunsetModule,
  WeatherModule,
  WorldClockModule,
  WorldNewsModule,
} from './GlobalSubModules';
import {
  AlertTriangle,
  Clock,
  CloudSun,
  Compass,
  Globe,
  Loader2,
  MapPin,
  Newspaper,
  Orbit,
  Radio,
  Sunrise,
  Wind,
} from 'lucide-react';

const GoogleMapsModule = lazy(() => import('./GoogleMapsModule'));
const EarthViewModule = lazy(() => import('./EarthViewModule'));
const SpaceExplorerModule = lazy(() => import('./SpaceExplorerModule'));

export type GlobalTabId =
  | 'weather'
  | 'maps'
  | 'earth'
  | 'space'
  | 'clock'
  | 'aqi'
  | 'sun'
  | 'countries'
  | 'location'
  | 'news'
  | 'alerts';

const GLOBAL_MODULES: Array<{
  id: GlobalTabId;
  label: string;
  short: string;
  subtitle: string;
  gradient: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'weather', label: 'NEXORA Weather', short: 'Weather', subtitle: 'Live 7-day forecast', gradient: 'from-purple-600 to-pink-500', Icon: CloudSun },
  { id: 'maps', label: 'Google Maps', short: 'Maps', subtitle: 'Routes, traffic & 3D', gradient: 'from-blue-600 to-purple-600', Icon: MapPin },
  { id: 'earth', label: 'NEXORA Earth 3D', short: '3D Earth', subtitle: 'Solar day/night & radar', gradient: 'from-indigo-600 to-cyan-500', Icon: Globe },
  { id: 'space', label: 'Space Explorer', short: 'Space', subtitle: 'Live ISS, Moon & Mars', gradient: 'from-purple-700 to-orange-500', Icon: Orbit },
  { id: 'clock', label: 'World Clock', short: 'Clock', subtitle: 'Time zones & converter', gradient: 'from-violet-600 to-fuchsia-500', Icon: Clock },
  { id: 'aqi', label: 'Air Quality', short: 'AQI', subtitle: 'Global PM2.5 & alerts', gradient: 'from-emerald-600 to-teal-500', Icon: Wind },
  { id: 'sun', label: 'Sunrise & Sunset', short: 'Sun', subtitle: 'Golden hour & daylight', gradient: 'from-amber-500 to-orange-500', Icon: Sunrise },
  { id: 'countries', label: 'Explore World', short: 'Countries', subtitle: 'Flags, capitals & culture', gradient: 'from-pink-600 to-orange-500', Icon: Compass },
  { id: 'location', label: 'Live Location', short: 'Share Live', subtitle: 'Opt-in with friends', gradient: 'from-teal-600 to-sky-500', Icon: Radio },
  { id: 'news', label: 'World News', short: 'News', subtitle: 'Live official headlines', gradient: 'from-fuchsia-600 to-purple-600', Icon: Newspaper },
  { id: 'alerts', label: 'Earth Alerts', short: 'Alerts', subtitle: 'USGS & NASA EONET', gradient: 'from-rose-600 to-orange-600', Icon: AlertTriangle },
];

export interface GlobalExploreViewProps {
  currentUid: string;
  friendUids: string[];
  profilesMap: Record<string, Profile>;
  initialTab?: GlobalTabId;
}

export default function GlobalExploreView({
  currentUid,
  friendUids,
  profilesMap,
  initialTab = 'weather',
}: GlobalExploreViewProps) {
  const [activeTab, setActiveTab] = useState<GlobalTabId>(initialTab);
  const [mapFocus, setMapFocus] = useState<FocusCoords | null>(null);
  const [earthFocus, setEarthFocus] = useState<FocusCoords | null>(null);

  const handleOpenInMaps = (coords: FocusCoords) => {
    setMapFocus({ ...coords });
    setActiveTab('maps');
  };

  const handleOpenInEarth = (coords: FocusCoords) => {
    setEarthFocus({ ...coords });
    setActiveTab('earth');
  };

  const activeMeta = GLOBAL_MODULES.find((m) => m.id === activeTab) || GLOBAL_MODULES[0];

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Futuristic NEXORA Global Explore Header */}
      <div className="rounded-3xl bg-gradient-to-r from-purple-700 via-pink-600 to-orange-500 p-5 sm:p-6 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-white/85">
              <Globe className="w-3.5 h-3.5" />
              NEXORA Global Explore
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
              {activeMeta.label}
            </h1>
            <p className="text-xs sm:text-sm text-white/90 mt-0.5">
              Connect. Create. Share. Discover. — Live planetary weather, maps, 3D Earth, news, air quality & alerts.
            </p>
          </div>
        </div>
      </div>

      {/* Responsive 11-Module Switcher Strip */}
      <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-11 gap-2">
        {GLOBAL_MODULES.map((mod) => {
          const Icon = mod.Icon;
          const isActive = mod.id === activeTab;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => setActiveTab(mod.id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2.5 text-center transition-all border ${
                isActive
                  ? `bg-gradient-to-br ${mod.gradient} text-white border-transparent shadow-md scale-[1.02]`
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-purple-400'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[11px] font-bold leading-tight truncate max-w-full">
                {mod.short}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Module Stage */}
      <div className="min-h-[420px]">
        {activeTab === 'weather' && <WeatherModule onOpenInMaps={handleOpenInMaps} />}
        {activeTab === 'maps' && (
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-[460px] rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin mr-2 text-purple-500" />
                Loading Google Maps…
              </div>
            }
          >
            <GoogleMapsModule focusCoords={mapFocus} />
          </Suspense>
        )}
        {activeTab === 'earth' && (
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-[460px] rounded-3xl border border-slate-800 bg-[#020612] text-slate-300">
                <Loader2 className="w-6 h-6 animate-spin mr-2 text-purple-400" />
                Initializing 3D Earth…
              </div>
            }
          >
            <EarthViewModule focusCoords={earthFocus} onOpenInMaps={handleOpenInMaps} />
          </Suspense>
        )}
        {activeTab === 'space' && (
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-[460px] rounded-3xl border border-slate-800 bg-[#050918] text-slate-300">
                <Loader2 className="w-6 h-6 animate-spin mr-2 text-purple-400" />
                Loading Space Explorer…
              </div>
            }
          >
            <SpaceExplorerModule onOpenInMaps={handleOpenInMaps} onOpenInEarth={handleOpenInEarth} />
          </Suspense>
        )}
        {activeTab === 'clock' && <WorldClockModule />}
        {activeTab === 'aqi' && <AirQualityModule />}
        {activeTab === 'sun' && <SunriseSunsetModule />}
        {activeTab === 'countries' && (
          <ExploreWorldModule onOpenInMaps={handleOpenInMaps} onOpenInEarth={handleOpenInEarth} />
        )}
        {activeTab === 'location' && (
          <LiveLocationModule
            currentUid={currentUid}
            friendUids={friendUids}
            profilesMap={profilesMap}
            onOpenInMaps={handleOpenInMaps}
          />
        )}
        {activeTab === 'news' && <WorldNewsModule />}
        {activeTab === 'alerts' && (
          <EarthAlertsModule onOpenInMaps={handleOpenInMaps} onOpenInEarth={handleOpenInEarth} />
        )}
      </div>
    </div>
  );
}
