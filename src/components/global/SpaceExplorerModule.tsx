import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Globe2,
  Loader2,
  MapPin,
  Orbit,
  RefreshCw,
  Rocket,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { FocusCoords } from './GoogleMapsModule';

interface IssTelemetry {
  name: string;
  noradId: number;
  lat: number;
  lon: number;
  altitudeKm: number | null;
  velocityKmh: number | null;
  visibility: string;
  footprintKm: number | null;
  timestampMs: number;
  source: string;
}

interface NasaGalleryItem {
  id: string;
  title: string;
  description: string;
  dateCreated: string;
  center: string;
  imageUrl: string;
  keywords: string[];
}

interface NasaApod {
  title: string;
  explanation: string;
  date: string;
  url: string;
  hdurl: string;
  mediaType: string;
  copyright: string;
}

const SPACE_TOPICS = [
  { id: 'earth', label: 'Earth from Space', query: 'earth from space' },
  { id: 'moon', label: 'Moon Exploration', query: 'apollo moon surface' },
  { id: 'mars', label: 'Mars Rovers', query: 'mars perseverance rover' },
  { id: 'iss', label: 'ISS Orbit', query: 'international space station' },
  { id: 'webb', label: 'Deep Space Webb', query: 'james webb nebula' },
  { id: 'sun', label: 'Solar Activity', query: 'solar dynamics observatory sun' },
];

const PLANETARY_REFERENCE = [
  {
    body: 'Earth',
    subtitle: 'Home Planet · Dynamic Biosphere',
    distance: '1.00 AU (149.6M km from Sun)',
    dayLength: '23h 56m 04s',
    gravity: '9.81 m/s²',
    accent: 'from-purple-600 to-cyan-500',
  },
  {
    body: 'The Moon',
    subtitle: 'Earth Natural Satellite · Artemis Target',
    distance: '384,400 km avg from Earth',
    dayLength: '27.3 Earth days',
    gravity: '1.62 m/s²',
    accent: 'from-slate-600 to-indigo-500',
  },
  {
    body: 'Mars',
    subtitle: 'The Red Planet · Perseverance & Curiosity',
    distance: '225M km avg from Sun (1.52 AU)',
    dayLength: '24h 37m 22s (1 Sol)',
    gravity: '3.72 m/s²',
    accent: 'from-orange-600 to-pink-600',
  },
];

export default function SpaceExplorerModule({
  onOpenInMaps,
  onOpenInEarth,
}: {
  onOpenInMaps?: (coords: FocusCoords) => void;
  onOpenInEarth?: (coords: FocusCoords) => void;
}) {
  const [iss, setIss] = useState<IssTelemetry | null>(null);
  const [issUpdatedAt, setIssUpdatedAt] = useState<string>('');
  const [issLoading, setIssLoading] = useState(true);
  const [issError, setIssError] = useState<string | null>(null);

  const [topicQuery, setTopicQuery] = useState('earth from space');
  const [searchInput, setSearchInput] = useState('');
  const [gallery, setGallery] = useState<NasaGalleryItem[]>([]);
  const [apod, setApod] = useState<NasaApod | null>(null);
  const [spaceSource, setSpaceSource] = useState('');
  const [spaceUpdatedAt, setSpaceUpdatedAt] = useState('');
  const [spaceLoading, setSpaceLoading] = useState(true);
  const [spaceError, setSpaceError] = useState<string | null>(null);

  const fetchIss = useCallback(async () => {
    setIssLoading(true);
    try {
      const res = await fetch('/api/global/iss');
      const data = await res.json();
      if (!res.ok || !data?.ok || !data.iss) {
        throw new Error(data?.error || 'Could not load ISS telemetry.');
      }
      setIss(data.iss as IssTelemetry);
      setIssUpdatedAt(data.updatedAt || new Date().toISOString());
      setIssError(null);
    } catch (err) {
      setIssError(err instanceof Error ? err.message : 'ISS telemetry unavailable.');
    } finally {
      setIssLoading(false);
    }
  }, []);

  const fetchSpaceGallery = useCallback(async (q: string) => {
    setSpaceLoading(true);
    setSpaceError(null);
    try {
      const res = await fetch(`/api/global/space?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Could not load NASA imagery archive.');
      }
      setGallery(Array.isArray(data.gallery) ? data.gallery : []);
      setApod(data.apod || null);
      setSpaceSource(data.source || 'NASA Open APIs');
      setSpaceUpdatedAt(data.updatedAt || new Date().toISOString());
    } catch (err) {
      setSpaceError(err instanceof Error ? err.message : 'Could not fetch space imagery.');
    } finally {
      setSpaceLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchIss();
    const timer = window.setInterval(() => {
      void fetchIss();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [fetchIss]);

  useEffect(() => {
    void fetchSpaceGallery(topicQuery);
  }, [topicQuery, fetchSpaceGallery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchInput.trim();
    if (!clean) return;
    setTopicQuery(clean);
  };

  return (
    <div className="space-y-5">
      {/* Top ISS Live Telemetry Deck */}
      <div className="rounded-3xl border border-slate-800 bg-[#050918] text-white p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-purple-300">
              <Orbit className="w-3.5 h-3.5" />
              Live Orbital Telemetry · NORAD #25544
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight mt-0.5">
              {iss?.name || 'International Space Station (ISS)'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchIss()}
              disabled={issLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 disabled:opacity-60 min-h-[40px]"
            >
              {issLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Refresh ISS
            </button>
            {iss && onOpenInEarth && (
              <button
                type="button"
                onClick={() =>
                  onOpenInEarth({
                    lat: iss.lat,
                    lng: iss.lon,
                    label: `${iss.name} Live Overhead`,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 px-3.5 py-2 text-xs font-bold text-white shadow-md min-h-[40px]"
              >
                <Globe2 className="w-3.5 h-3.5" />
                Track on 3D Earth
              </button>
            )}
            {iss && onOpenInMaps && (
              <button
                type="button"
                onClick={() =>
                  onOpenInMaps({
                    lat: iss.lat,
                    lng: iss.lon,
                    label: `${iss.name} Ground Track`,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-semibold text-white min-h-[40px]"
              >
                <MapPin className="w-3.5 h-3.5 text-orange-400" />
                Ground Track Map
              </button>
            )}
          </div>
        </div>

        {issError && !iss ? (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-800 bg-amber-950/40 px-4 py-3 text-xs text-amber-200">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              {issError}
            </span>
            <button type="button" onClick={() => void fetchIss()} className="font-bold underline shrink-0">
              Retry
            </button>
          </div>
        ) : iss ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Latitude</div>
                <div className="text-lg font-black text-white mt-0.5 tabular-nums">
                  {iss.lat.toFixed(3)}°
                </div>
              </div>
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Longitude</div>
                <div className="text-lg font-black text-white mt-0.5 tabular-nums">
                  {iss.lon.toFixed(3)}°
                </div>
              </div>
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Altitude</div>
                <div className="text-lg font-black text-purple-300 mt-0.5 tabular-nums">
                  {iss.altitudeKm !== null ? `${iss.altitudeKm} km` : 'LEO (~420 km)'}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Orbital Speed</div>
                <div className="text-lg font-black text-orange-300 mt-0.5 tabular-nums">
                  {iss.velocityKmh !== null ? `${iss.velocityKmh.toLocaleString()} km/h` : '~27,600 km/h'}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3 col-span-2 sm:col-span-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Lighting</div>
                <div className="text-sm font-bold text-pink-300 mt-1 capitalize inline-flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                  {iss.visibility}
                </div>
              </div>
            </div>
            <div className="text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>Source: {iss.source}</span>
              <span className="font-mono">
                Last telemetry: {issUpdatedAt ? new Date(issUpdatedAt).toLocaleTimeString() : 'Live'}
              </span>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2 text-xs text-slate-400 py-4">
            <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
            Connecting to orbital ISS telemetry…
          </div>
        )}
      </div>

      {/* Earth, Moon & Mars Comparison Strip (verified NASA JPL reference metrics) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {PLANETARY_REFERENCE.map((p) => (
          <div
            key={p.body}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 shadow-sm"
          >
            <div className={`inline-block rounded-lg bg-gradient-to-r ${p.accent} px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white`}>
              {p.body}
            </div>
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">{p.subtitle}</div>
            <div className="text-xs space-y-1 text-slate-700 dark:text-slate-200 pt-1 border-t border-slate-100 dark:border-slate-800">
              <div><span className="text-slate-400">Distance:</span> {p.distance}</div>
              <div><span className="text-slate-400">Day cycle:</span> {p.dayLength}</div>
              <div><span className="text-slate-400">Surface gravity:</span> {p.gravity}</div>
            </div>
          </div>
        ))}
      </div>

      {/* NASA Astronomy Picture of the Day + Space Imagery Search */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
              <Rocket className="w-3.5 h-3.5" />
              NASA Open Space Explorer
            </div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              Moon, Mars & Deep Space Imagery
            </h3>
          </div>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full sm:w-auto">
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search NASA archive (e.g. Mars, Saturn)..."
                className="w-full bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-purple-600 to-orange-500 px-3.5 py-2 text-xs font-bold text-white min-h-[38px]"
            >
              Explore
            </button>
          </form>
        </div>

        {/* Topic Quick Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {SPACE_TOPICS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTopicQuery(t.query)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold shrink-0 transition-colors min-h-[36px] ${
                topicQuery.toLowerCase() === t.query.toLowerCase()
                  ? 'bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-purple-100 dark:hover:bg-purple-950/40'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Optional APOD Featured Banner */}
        {apod && apod.mediaType === 'image' && apod.url && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 rounded-2xl border border-purple-200 dark:border-purple-900/50 bg-purple-50/50 dark:bg-purple-950/20 p-3.5">
            <div className="md:col-span-5 rounded-xl overflow-hidden bg-slate-950 h-48 md:h-auto">
              <img src={apod.url} alt={apod.title} className="w-full h-full object-cover" loading="lazy" />
            </div>
            <div className="md:col-span-7 flex flex-col justify-between space-y-2">
              <div>
                <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                  <Sparkles className="w-3 h-3" />
                  NASA Astronomy Picture of the Day · {apod.date}
                </div>
                <h4 className="text-base font-black text-slate-900 dark:text-white mt-0.5">{apod.title}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{apod.explanation}</p>
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                Credit: {apod.copyright}
              </div>
            </div>
          </div>
        )}

        {/* Loading / Error / Gallery Grid */}
        {spaceLoading ? (
          <div className="flex items-center justify-center py-12 text-slate-500 text-xs gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-purple-500" />
            Fetching NASA mission imagery…
          </div>
        ) : spaceError ? (
          <div className="flex items-center justify-between rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-4 text-xs text-rose-700 dark:text-rose-200">
            <span>{spaceError}</span>
            <button
              type="button"
              onClick={() => void fetchSpaceGallery(topicQuery)}
              className="font-bold underline shrink-0 ml-3"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {gallery.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 overflow-hidden flex flex-col"
              >
                <div className="h-44 bg-slate-900 overflow-hidden">
                  <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" loading="lazy" />
                </div>
                <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-orange-500">
                      {item.center} {item.dateCreated ? `· ${item.dateCreated.slice(0, 10)}` : ''}
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 mt-0.5">
                      {item.title}
                    </h4>
                    {item.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3 mt-1">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {spaceSource && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="inline-flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-purple-500" />
              Source: {spaceSource}
            </span>
            <span>Updated: {spaceUpdatedAt ? new Date(spaceUpdatedAt).toLocaleString() : 'Live'}</span>
          </div>
        )}
      </div>
    </div>
  );
}
