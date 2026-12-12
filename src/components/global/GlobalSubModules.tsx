import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { Profile } from '../../types';
import type { FocusCoords } from './GoogleMapsModule';
import {
  AlertTriangle,
  ArrowRightLeft,
  Clock,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Compass,
  Droplets,
  ExternalLink,
  Flame,
  Gauge,
  Globe,
  Loader2,
  LocateFixed,
  MapPin,
  Newspaper,
  Plus,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Users,
  Wind,
} from 'lucide-react';

// ============================================================================
// 1. NEXORA WEATHER (Open-Meteo Live API)
// ============================================================================
interface WeatherPayload {
  ok: boolean;
  source: string;
  updatedAt?: string;
  location: { name: string; country: string; admin1?: string; lat: number; lon: number; timezone: string };
  current: {
    tempC: number | null;
    feelsLikeC: number | null;
    humidity: number | null;
    windKmh: number | null;
    cloudCover: number | null;
    pressureHpa: number | null;
    precipitationMm: number;
    condition: string;
    kind: string;
    isDay: boolean;
  };
  hourly: Array<{ time: string; tempC: number | null; rainProb: number; precipMm: number; label: string; kind: string }>;
  daily: Array<{
    date: string;
    maxC: number | null;
    minC: number | null;
    sunrise: string;
    sunset: string;
    uvMax: number | null;
    precipSumMm: number;
    rainProbMax: number;
    windMaxKmh: number | null;
    label: string;
    kind: string;
  }>;
  error?: string;
}

function WeatherGlyph({ kind, className = 'w-5 h-5' }: { kind: string; className?: string }) {
  switch (kind) {
    case 'clear':
      return <Sun className={`${className} text-amber-400`} />;
    case 'partly':
      return <CloudSun className={`${className} text-amber-300`} />;
    case 'rain':
      return <CloudRain className={`${className} text-sky-400`} />;
    case 'storm':
      return <CloudLightning className={`${className} text-purple-400`} />;
    case 'snow':
      return <CloudSnow className={`${className} text-cyan-200`} />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-400`} />;
    default:
      return <Cloud className={`${className} text-slate-300`} />;
  }
}

export function WeatherModule({ onOpenInMaps }: { onOpenInMaps?: (c: FocusCoords) => void }) {
  const [queryText, setQueryText] = useState('Kathmandu');
  const [unit, setUnit] = useState<'C' | 'F'>('C');
  const [data, setData] = useState<WeatherPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fmtTemp = (c: number | null) => {
    if (c === null || !Number.isFinite(c)) return '—';
    return unit === 'C' ? `${Math.round(c)}°C` : `${Math.round((c * 9) / 5 + 32)}°F`;
  };

  const loadWeather = useCallback(async (params: { q?: string; lat?: number; lon?: number }) => {
    setLoading(true);
    setError(null);
    try {
      const qs =
        params.lat !== undefined && params.lon !== undefined
          ? `lat=${params.lat}&lon=${params.lon}`
          : `q=${encodeURIComponent(params.q || 'Kathmandu')}`;
      const res = await fetch(`/api/global/weather?${qs}`);
      const json = (await res.json()) as WeatherPayload;
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Could not load weather forecast.');
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Weather service unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWeather({ q: 'Kathmandu' });
  }, [loadWeather]);

  const handleLocate = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => void loadWeather({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => setError('Location access denied. Search any city or country instead.'),
      { timeout: 8000 }
    );
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (queryText.trim()) void loadWeather({ q: queryText.trim() });
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <div className="flex-1 min-w-[200px] flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search any city or country (e.g. Tokyo, Pokhara, London)..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
        >
          Search
        </button>
        <button
          type="button"
          onClick={handleLocate}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-purple-400"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          My City
        </button>
        <button
          type="button"
          onClick={() => setUnit((u) => (u === 'C' ? 'F' : 'C'))}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold text-purple-600 dark:text-purple-400"
        >
          °{unit}
        </button>
      </form>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadWeather({ q: queryText || 'Kathmandu' })}
            className="font-bold underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center justify-center py-16 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mr-2 text-purple-500" />
          Loading live weather…
        </div>
      ) : data ? (
        <>
          {/* Hero Current Card */}
          <div className="rounded-3xl bg-gradient-to-br from-purple-700 via-pink-600 to-orange-500 p-6 text-white shadow-xl">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/85">
                  <MapPin className="w-3.5 h-3.5" />
                  {data.location.name}
                  {data.location.country ? `, ${data.location.country}` : ''}
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <span className="text-5xl font-black tracking-tight">{fmtTemp(data.current.tempC)}</span>
                  <WeatherGlyph kind={data.current.kind} className="w-12 h-12" />
                </div>
                <div className="mt-1 text-sm font-semibold text-white/95">
                  {data.current.condition} · Feels like {fmtTemp(data.current.feelsLikeC)}
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                {onOpenInMaps && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenInMaps({
                        lat: data.location.lat,
                        lng: data.location.lon,
                        label: data.location.name,
                      })
                    }
                    className="rounded-xl bg-white/20 hover:bg-white/30 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    View on Map
                  </button>
                )}
                <span className="text-[11px] text-white/80">
                  {data.location.timezone}
                </span>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Humidity', value: `${data.current.humidity ?? '—'}%`, Icon: Droplets },
                { label: 'Wind', value: `${Math.round(data.current.windKmh ?? 0)} km/h`, Icon: Wind },
                { label: 'Rain Now', value: `${data.current.precipitationMm ?? 0} mm`, Icon: CloudDrizzle },
                { label: 'Pressure', value: `${Math.round(data.current.pressureHpa ?? 0)} hPa`, Icon: Gauge },
              ].map(({ label, value, Icon }) => (
                <div key={label} className="rounded-2xl bg-white/15 px-3.5 py-2.5">
                  <div className="inline-flex items-center gap-1 text-[11px] text-white/80">
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </div>
                  <div className="text-base font-bold mt-0.5">{value}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 24-Hour Rain & Temperature Forecast */}
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              Next 24 Hours · Rain & Temp Forecast
            </h4>
            <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
              {data.hourly.slice(0, 16).map((h) => {
                const hourLabel = h.time.split('T')[1]?.slice(0, 5) || h.time;
                return (
                  <div
                    key={h.time}
                    className="flex flex-col items-center justify-between rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2.5 min-w-[68px]"
                  >
                    <span className="text-[11px] font-semibold text-slate-500">{hourLabel}</span>
                    <WeatherGlyph kind={h.kind} className="w-5 h-5 my-1.5" />
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{fmtTemp(h.tempC)}</span>
                    <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 mt-0.5">
                      {h.rainProb}% rain
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7-Day Forecast */}
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              7-Day Forecast
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.daily.map((d, idx) => {
                const dayName =
                  idx === 0
                    ? 'Today'
                    : new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      });
                return (
                  <div key={d.date} className="flex items-center justify-between py-2.5 gap-2 text-xs">
                    <div className="w-28 font-semibold text-slate-800 dark:text-slate-100">{dayName}</div>
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <WeatherGlyph kind={d.kind} className="w-4 h-4 shrink-0" />
                      <span className="text-slate-600 dark:text-slate-300 truncate">{d.label}</span>
                    </div>
                    <div className="text-sky-600 dark:text-sky-400 font-semibold w-14 text-right">
                      {d.rainProbMax}%
                    </div>
                    <div className="w-24 text-right font-bold text-slate-900 dark:text-white">
                      {fmtTemp(d.maxC)}{' '}
                      <span className="font-normal text-slate-400">/ {fmtTemp(d.minC)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span>Source: {data.source}</span>
              {data.updatedAt && <span>Updated {new Date(data.updatedAt).toLocaleTimeString()}</span>}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

// ============================================================================
// 2. WORLD CLOCK & TIME ZONE CONVERTER
// ============================================================================
const WORLD_CLOCK_CATALOG = [
  { label: 'Kathmandu', country: 'Nepal', tz: 'Asia/Kathmandu' },
  { label: 'New York', country: 'USA', tz: 'America/New_York' },
  { label: 'London', country: 'UK', tz: 'Europe/London' },
  { label: 'Tokyo', country: 'Japan', tz: 'Asia/Tokyo' },
  { label: 'Dubai', country: 'UAE', tz: 'Asia/Dubai' },
  { label: 'Sydney', country: 'Australia', tz: 'Australia/Sydney' },
  { label: 'New Delhi', country: 'India', tz: 'Asia/Kolkata' },
  { label: 'Singapore', country: 'Singapore', tz: 'Asia/Singapore' },
  { label: 'Paris', country: 'France', tz: 'Europe/Paris' },
  { label: 'Los Angeles', country: 'USA', tz: 'America/Los_Angeles' },
  { label: 'Toronto', country: 'Canada', tz: 'America/Toronto' },
  { label: 'Seoul', country: 'South Korea', tz: 'Asia/Seoul' },
  { label: 'São Paulo', country: 'Brazil', tz: 'America/Sao_Paulo' },
  { label: 'Cairo', country: 'Egypt', tz: 'Africa/Cairo' },
  { label: 'Berlin', country: 'Germany', tz: 'Europe/Berlin' },
  { label: 'Auckland', country: 'New Zealand', tz: 'Pacific/Auckland' },
];

export function WorldClockModule() {
  const [now, setNow] = useState(() => new Date());
  const [selectedTzs, setSelectedTzs] = useState<string[]>([
    'Asia/Kathmandu',
    'America/New_York',
    'Europe/London',
    'Asia/Tokyo',
    'Asia/Dubai',
    'Australia/Sydney',
  ]);
  const [addTz, setAddTz] = useState('Asia/Kolkata');

  // Time zone converter state
  const [fromTz, setFromTz] = useState('Asia/Kathmandu');
  const [toTz, setToTz] = useState('America/New_York');
  const [baseHour, setBaseHour] = useState(12);
  const [baseMinute, setBaseMinute] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const formatInTz = (date: Date, tz: string, opts: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts }).format(date);
    } catch {
      return date.toLocaleTimeString();
    }
  };

  // Approximate offset difference between fromTz and toTz at today's date
  const convertedPreview = useMemo(() => {
    try {
      const ref = new Date();
      ref.setSeconds(0, 0);
      const getParts = (tz: string) => {
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone: tz,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(ref);
        const val = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
        return Date.UTC(val('year'), val('month') - 1, val('day'), val('hour') % 24, val('minute'));
      };
      const offsetDiffMs = getParts(toTz) - getParts(fromTz);
      const sourceUtc = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate(), baseHour, baseMinute);
      const targetDate = new Date(sourceUtc + offsetDiffMs);
      const hh = String(targetDate.getUTCHours()).padStart(2, '0');
      const mm = String(targetDate.getUTCMinutes()).padStart(2, '0');
      const dayShift =
        targetDate.getUTCDate() === ref.getUTCDate()
          ? 'Same day'
          : targetDate.getTime() > sourceUtc
          ? 'Next day (+1d)'
          : 'Previous day (-1d)';
      const h12 = targetDate.getUTCHours() % 12 || 12;
      const ampm = targetDate.getUTCHours() >= 12 ? 'PM' : 'AM';
      return { time24: `${hh}:${mm}`, time12: `${h12}:${mm} ${ampm}`, dayShift };
    } catch {
      return { time24: '—', time12: '—', dayShift: '' };
    }
  }, [fromTz, toTz, baseHour, baseMinute]);

  return (
    <div className="space-y-5">
      {/* Add city bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Local Device Time:{' '}
          <span className="text-slate-900 dark:text-white font-bold">
            {now.toLocaleTimeString()} · {now.toLocaleDateString()}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={addTz}
            onChange={(e) => setAddTz(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
          >
            {WORLD_CLOCK_CATALOG.map((c) => (
              <option key={c.tz} value={c.tz}>
                {c.label}, {c.country}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              if (!selectedTzs.includes(addTz)) setSelectedTzs((prev) => [...prev, addTz]);
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 px-3 py-2 text-xs font-bold text-white"
          >
            <Plus className="w-3.5 h-3.5" />
            Add City
          </button>
        </div>
      </div>

      {/* Live City Clocks Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {selectedTzs.map((tz) => {
          const info = WORLD_CLOCK_CATALOG.find((c) => c.tz === tz) || { label: tz, country: '', tz };
          const hourNum = Number(formatInTz(now, tz, { hour: '2-digit', hour12: false })) % 24;
          const isDay = hourNum >= 6 && hourNum < 18;
          return (
            <div
              key={tz}
              className={`relative rounded-3xl p-4 border shadow-sm transition-all ${
                isDay
                  ? 'bg-gradient-to-br from-white to-orange-50 dark:from-slate-900 dark:to-slate-800 border-orange-200/70 dark:border-slate-700'
                  : 'bg-gradient-to-br from-slate-900 to-purple-950 text-white border-purple-900/60'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedTzs((prev) => prev.filter((x) => x !== tz))}
                className="absolute top-3 right-3 p-1 rounded-lg opacity-60 hover:opacity-100"
                title="Remove city"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <div className="text-xs font-semibold opacity-75">
                {info.country || tz} · {isDay ? 'Daytime' : 'Night'}
              </div>
              <div className="text-base font-bold mt-0.5">{info.label}</div>
              <div className="text-3xl font-black tracking-tight font-mono mt-2">
                {formatInTz(now, tz, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
              </div>
              <div className="text-xs opacity-75 mt-1">
                {formatInTz(now, tz, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Time Zone Converter */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <ArrowRightLeft className="w-4 h-4 text-purple-500" />
          Time Zone Converter
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">From City</label>
            <select
              value={fromTz}
              onChange={(e) => setFromTz(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
            >
              {WORLD_CLOCK_CATALOG.map((c) => (
                <option key={c.tz} value={c.tz}>
                  {c.label} ({c.country})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Time ({String(baseHour).padStart(2, '0')}:{String(baseMinute).padStart(2, '0')})
            </label>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={23}
                value={baseHour}
                onChange={(e) => setBaseHour(Number(e.target.value))}
                className="flex-1 accent-purple-600"
              />
              <select
                value={baseMinute}
                onChange={(e) => setBaseMinute(Number(e.target.value))}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs font-semibold text-slate-900 dark:text-white"
              >
                {[0, 15, 30, 45].map((m) => (
                  <option key={m} value={m}>
                    :{String(m).padStart(2, '0')}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">To City</label>
            <select
              value={toTz}
              onChange={(e) => setToTz(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
            >
              {WORLD_CLOCK_CATALOG.map((c) => (
                <option key={c.tz} value={c.tz}>
                  {c.label} ({c.country})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="rounded-2xl bg-gradient-to-r from-purple-50 to-orange-50 dark:from-purple-950/40 dark:to-orange-950/30 border border-purple-200/70 dark:border-purple-800/60 p-4 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            Converted time in <span className="font-bold text-slate-900 dark:text-white">{toTz.split('/')[1]?.replace('_', ' ') || toTz}</span>:
          </div>
          <div className="flex items-center gap-3">
            <span className="text-2xl font-black text-purple-700 dark:text-purple-300 font-mono">
              {convertedPreview.time12}
            </span>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              {convertedPreview.dayShift}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. AIR QUALITY (Open-Meteo Air Quality API)
// ============================================================================
interface AqiPayload {
  ok: boolean;
  source: string;
  updatedAt?: string;
  location: { name: string; country: string; lat: number; lon: number };
  current: {
    usAqi: number;
    europeanAqi: number | null;
    pm25: number | null;
    pm10: number | null;
    ozone: number | null;
    no2: number | null;
    so2: number | null;
    co: number | null;
    category: string;
    tone: string;
    advice: string;
    alertActive: boolean;
  };
  hourly: Array<{ time: string; usAqi: number | null; pm25: number | null }>;
  error?: string;
}

export function AirQualityModule() {
  const [city, setCity] = useState('Kathmandu');
  const [data, setData] = useState<AqiPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAqi = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/global/air-quality?q=${encodeURIComponent(q)}`);
      const json = (await res.json()) as AqiPayload;
      if (!res.ok || !json.ok) throw new Error(json.error || 'Could not fetch AQI.');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Air quality service unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAqi('Kathmandu');
  }, [loadAqi]);

  const toneBg: Record<string, string> = {
    emerald: 'from-emerald-600 to-teal-500',
    amber: 'from-amber-500 to-orange-500',
    orange: 'from-orange-600 to-amber-600',
    red: 'from-rose-600 to-red-600',
    purple: 'from-purple-700 to-fuchsia-600',
    rose: 'from-rose-800 to-red-900',
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (city.trim()) void loadAqi(city.trim());
        }}
        className="flex items-center gap-2"
      >
        <div className="flex-1 flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Check AQI for any city (e.g. Kathmandu, Delhi, Tokyo, Zurich)..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-gradient-to-r from-purple-600 to-orange-500 px-4 py-2.5 text-xs font-bold text-white"
        >
          Check AQI
        </button>
      </form>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-3.5 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => void loadAqi(city)} className="font-bold underline">
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center justify-center py-16 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mr-2 text-purple-500" />
          Measuring live air quality…
        </div>
      ) : data ? (
        <>
          {data.current.alertActive && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-orange-300 dark:border-orange-700 bg-orange-50 dark:bg-orange-950/40 p-3.5 text-xs text-orange-900 dark:text-orange-200">
              <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Air Quality Health Alert:</span> {data.current.advice}
              </div>
            </div>
          )}

          <div
            className={`rounded-3xl bg-gradient-to-br ${
              toneBg[data.current.tone] || toneBg.amber
            } p-6 text-white shadow-xl`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-white/85">
                  {data.location.name}
                  {data.location.country ? `, ${data.location.country}` : ''}
                </div>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="text-5xl font-black">{data.current.usAqi}</span>
                  <span className="text-xs uppercase font-bold tracking-wider bg-white/20 px-2.5 py-1 rounded-full">
                    US AQI
                  </span>
                  {data.current.europeanAqi !== null && (
                    <span className="text-xs font-semibold text-white/85">
                      EU AQI: {data.current.europeanAqi}
                    </span>
                  )}
                </div>
                <div className="text-lg font-bold mt-1">{data.current.category}</div>
                <p className="text-xs text-white/90 mt-1 max-w-xl">{data.current.advice}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              { label: 'PM2.5', value: data.current.pm25, unit: 'µg/m³' },
              { label: 'PM10', value: data.current.pm10, unit: 'µg/m³' },
              { label: 'Ozone (O₃)', value: data.current.ozone, unit: 'µg/m³' },
              { label: 'NO₂', value: data.current.no2, unit: 'µg/m³' },
              { label: 'SO₂', value: data.current.so2, unit: 'µg/m³' },
              { label: 'CO', value: data.current.co, unit: 'µg/m³' },
            ].map((p) => (
              <div
                key={p.label}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"
              >
                <div className="text-[11px] font-semibold text-slate-500">{p.label}</div>
                <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
                  {p.value !== null && Number.isFinite(p.value) ? Number(p.value).toFixed(1) : '—'}
                </div>
                <div className="text-[10px] text-slate-400">{p.unit}</div>
              </div>
            ))}
          </div>

          {/* 24h Hourly AQI Bar Strip */}
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              24-Hour US AQI Trend
            </h4>
            <div className="flex items-end gap-1.5 h-28 overflow-x-auto pb-1">
              {data.hourly.slice(0, 24).map((h) => {
                const val = h.usAqi ?? 0;
                const pct = Math.max(8, Math.min(100, (val / 250) * 100));
                const color =
                  val <= 50 ? 'bg-emerald-500' : val <= 100 ? 'bg-amber-400' : val <= 150 ? 'bg-orange-500' : 'bg-rose-600';
                return (
                  <div key={h.time} className="flex flex-col items-center gap-1 min-w-[24px] h-full justify-end">
                    <span className="text-[9px] font-bold text-slate-500">{val}</span>
                    <div className={`w-4 rounded-t-md ${color}`} style={{ height: `${pct}%` }} />
                    <span className="text-[9px] text-slate-400">{h.time.split('T')[1]?.slice(0, 2)}h</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 text-[11px] text-slate-400">Source: {data.source}</div>
          </div>
        </>
      ) : null}
    </div>
  );
}

// ============================================================================
// 4. SUNRISE, SUNSET & GOLDEN HOUR
// ============================================================================
interface SunPayload {
  ok: boolean;
  source: string;
  location: { name: string; country: string; lat: number; lon: number; timezone: string };
  sunrise: string;
  sunset: string;
  solarNoon: string;
  dayLengthSeconds: number;
  civilTwilightBegin: string;
  civilTwilightEnd: string;
  goldenHourMorning: { start: string; end: string };
  goldenHourEvening: { start: string; end: string };
  error?: string;
}

export function SunriseSunsetModule() {
  const [city, setCity] = useState('Kathmandu');
  const [data, setData] = useState<SunPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSun = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/global/sun?q=${encodeURIComponent(q)}`);
      const json = (await res.json()) as SunPayload;
      if (!res.ok || !json.ok) throw new Error(json.error || 'Could not compute solar times.');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Solar astronomy service unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSun('Kathmandu');
  }, [loadSun]);

  const fmtIso = (iso: string, tz?: string) => {
    try {
      const d = new Date(iso);
      return new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        ...(tz && tz !== 'auto' ? { timeZone: tz } : {}),
      }).format(d);
    } catch {
      return iso;
    }
  };

  const progressPct = useMemo(() => {
    if (!data) return 0;
    const start = Date.parse(data.sunrise);
    const end = Date.parse(data.sunset);
    const now = Date.now();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 50;
    return Math.max(0, Math.min(100, ((now - start) / (end - start)) * 100));
  }, [data]);

  const daylightText = data
    ? `${Math.floor(data.dayLengthSeconds / 3600)}h ${Math.floor((data.dayLengthSeconds % 3600) / 60)}m`
    : '—';

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (city.trim()) void loadSun(city.trim());
        }}
        className="flex items-center gap-2"
      >
        <div className="flex-1 flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Search any city for sunrise, sunset & golden hour..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-gradient-to-r from-orange-500 via-pink-500 to-purple-600 px-4 py-2.5 text-xs font-bold text-white"
        >
          Search
        </button>
      </form>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center justify-center py-16 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mr-2 text-orange-500" />
          Calculating solar times…
        </div>
      ) : data ? (
        <>
          <div className="rounded-3xl bg-gradient-to-br from-amber-500 via-orange-500 to-purple-700 p-6 text-white shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-white/85">
                  {data.location.name}
                  {data.location.country ? `, ${data.location.country}` : ''}
                </div>
                <div className="text-2xl font-black mt-0.5">Daylight: {daylightText}</div>
              </div>
              <Sun className="w-10 h-10 text-yellow-200" />
            </div>

            {/* Sun Arc Progress */}
            <div className="space-y-2">
              <div className="h-3 rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-yellow-200 via-amber-300 to-pink-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="inline-flex items-center gap-1">
                  <Sunrise className="w-4 h-4" />
                  {fmtIso(data.sunrise, data.location.timezone)}
                </span>
                <span className="text-white/85">Noon {fmtIso(data.solarNoon, data.location.timezone)}</span>
                <span className="inline-flex items-center gap-1">
                  <Sunset className="w-4 h-4" />
                  {fmtIso(data.sunset, data.location.timezone)}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                title: 'Morning Golden Hour',
                value: `${fmtIso(data.goldenHourMorning.start, data.location.timezone)} – ${fmtIso(data.goldenHourMorning.end, data.location.timezone)}`,
                accent: 'text-amber-600 dark:text-amber-400',
              },
              {
                title: 'Evening Golden Hour',
                value: `${fmtIso(data.goldenHourEvening.start, data.location.timezone)} – ${fmtIso(data.goldenHourEvening.end, data.location.timezone)}`,
                accent: 'text-orange-600 dark:text-orange-400',
              },
              {
                title: 'First Light (Civil)',
                value: fmtIso(data.civilTwilightBegin, data.location.timezone),
                accent: 'text-purple-600 dark:text-purple-400',
              },
              {
                title: 'Last Light (Civil)',
                value: fmtIso(data.civilTwilightEnd, data.location.timezone),
                accent: 'text-pink-600 dark:text-pink-400',
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
              >
                <div className="text-xs font-semibold text-slate-500">{card.title}</div>
                <div className={`text-sm font-black mt-1 ${card.accent}`}>{card.value}</div>
              </div>
            ))}
          </div>
          <div className="text-[11px] text-slate-400">Source: {data.source}</div>
        </>
      ) : null}
    </div>
  );
}

// ============================================================================
// 5. EXPLORE WORLD (REST Countries v3.1 API)
// ============================================================================
interface CountryItem {
  code: string;
  name: string;
  capital: string;
  region: string;
  subregion: string;
  population: number;
  lat: number;
  lon: number;
  flagUrl: string;
  languages: string[];
  currencies: string[];
  timezone: string;
}

const REGIONS = ['all', 'Asia', 'Europe', 'Americas', 'Africa', 'Oceania'];

export function ExploreWorldModule({
  onOpenInMaps,
  onOpenInEarth,
}: {
  onOpenInMaps?: (c: FocusCoords) => void;
  onOpenInEarth?: (c: FocusCoords) => void;
}) {
  const [search, setSearch] = useState('');
  const [region, setRegion] = useState('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<CountryItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCountries = useCallback(async (q: string, reg: string, p: number, append: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/global/countries?q=${encodeURIComponent(q)}&region=${encodeURIComponent(reg)}&page=${p}&pageSize=12`
      );
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Could not load countries.');
      setItems((prev) => (append ? [...prev, ...(json.items || [])] : json.items || []));
      setHasMore(Boolean(json.hasMore));
      setTotal(Number(json.total || 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Countries directory unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setPage(1);
      void loadCountries(search.trim(), region, 1, false);
    }, 220);
    return () => window.clearTimeout(t);
  }, [search, region, loadCountries]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[200px] flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Discover countries, capitals, or regions (e.g. Nepal, Japan, Paris)..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
        <span className="text-xs font-semibold text-slate-500 px-2">{total} countries</span>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {REGIONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRegion(r)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize shrink-0 ${
              region === r
                ? 'bg-gradient-to-r from-purple-600 to-orange-500 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map((c) => (
          <div
            key={c.code}
            className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm flex flex-col"
          >
            {c.flagUrl && (
              <div className="h-28 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <img src={c.flagUrl} alt={`${c.name} flag`} className="w-full h-full object-cover" loading="lazy" />
              </div>
            )}
            <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-900 dark:text-white truncate">{c.name}</h4>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300">
                    {c.region}
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <div><span className="font-semibold">Capital:</span> {c.capital}</div>
                  {c.population > 0 && (
                    <div><span className="font-semibold">Population:</span> {c.population.toLocaleString()}</div>
                  )}
                  {c.subregion && (
                    <div className="truncate"><span className="font-semibold">Subregion:</span> {c.subregion}</div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    Code: {c.code} · {c.lat.toFixed(1)}°, {c.lon.toFixed(1)}°
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {onOpenInMaps && (
                  <button
                    type="button"
                    onClick={() => onOpenInMaps({ lat: c.lat, lng: c.lon, label: `${c.name} (${c.capital})` })}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-purple-100 dark:hover:bg-purple-900/40 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100"
                  >
                    <MapPin className="w-3 h-3 text-purple-500" />
                    Google Maps
                  </button>
                )}
                {onOpenInEarth && (
                  <button
                    type="button"
                    onClick={() => onOpenInEarth({ lat: c.lat, lng: c.lon, label: c.name })}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-purple-600 to-orange-500 px-2.5 py-1.5 text-[11px] font-bold text-white"
                  >
                    <Globe className="w-3 h-3" />
                    3D Earth
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {hasMore && (
        <div className="text-center pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              const next = page + 1;
              setPage(next);
              void loadCountries(search.trim(), region, next, true);
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-2 text-xs font-bold text-purple-600 dark:text-purple-400 hover:border-purple-400"
          >
            {loading ? 'Loading…' : 'Load More Countries'}
          </button>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. OPT-IN LIVE LOCATION SHARING (Mutual Friends Only, Firestore)
// ============================================================================
interface LocationShareDoc {
  uid: string;
  lat: number;
  lng: number;
  accuracy?: number;
  label?: string;
  active: boolean;
  audience: 'friends' | 'selected';
  sharedWithUids?: string[];
  durationMinutes?: number;
  startedAtMs?: number;
  expiresAtMs: number;
}

export function LiveLocationModule({
  currentUid,
  friendUids,
  profilesMap,
  onOpenInMaps,
}: {
  currentUid: string;
  friendUids: string[];
  profilesMap: Record<string, Profile>;
  onOpenInMaps?: (c: FocusCoords) => void;
}) {
  const [consentChecked, setConsentChecked] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [audience, setAudience] = useState<'friends' | 'selected'>('friends');
  const [selectedFriendUids, setSelectedFriendUids] = useState<string[]>([]);
  const [label, setLabel] = useState('');
  const [myShare, setMyShare] = useState<LocationShareDoc | null>(null);
  const [friendShares, setFriendShares] = useState<LocationShareDoc[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedFriendUids((prev) => prev.filter((id) => friendUids.includes(id)));
  }, [friendUids]);

  // Subscribe to own share & active shares
  useEffect(() => {
    if (!currentUid) return;
    const unsubOwn = onSnapshot(
      doc(db, 'locationShares', currentUid),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as LocationShareDoc;
          if (d.active && d.expiresAtMs > Date.now()) setMyShare(d);
          else setMyShare(null);
        } else {
          setMyShare(null);
        }
      },
      () => {
        // Ignore permission/offline errors gently
      }
    );

    const q = query(collection(db, 'locationShares'), where('sharedWithUids', 'array-contains', currentUid));
    const unsubFriends = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const friendSet = new Set(friendUids);
        const rows: LocationShareDoc[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as LocationShareDoc;
          if (d.active && d.uid !== currentUid && friendSet.has(d.uid) && d.expiresAtMs > now) {
            rows.push(d);
          }
        });
        setFriendShares(rows);
      },
      () => {
        setFriendShares([]);
      }
    );

    return () => {
      unsubOwn();
      unsubFriends();
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [currentUid, friendUids]);

  const stopSharing = async () => {
    setBusy(true);
    setError(null);
    try {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      await deleteDoc(doc(db, 'locationShares', currentUid));
      setMyShare(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not stop location sharing.');
    } finally {
      setBusy(false);
    }
  };

  const toggleSelectedFriend = (fUid: string) => {
    setSelectedFriendUids((prev) =>
      prev.includes(fUid) ? prev.filter((id) => id !== fUid) : [...prev, fUid].slice(0, 200)
    );
  };

  const startSharing = () => {
    if (!consentChecked) {
      setError('Please check the explicit consent box before sharing your live location.');
      return;
    }
    const targetUids =
      audience === 'selected'
        ? selectedFriendUids.filter((id) => friendUids.includes(id)).slice(0, 200)
        : friendUids.slice(0, 200);
    if (audience === 'selected' && targetUids.length === 0) {
      setError('Select at least one friend to share your location with.');
      return;
    }
    if (!navigator.geolocation) {
      setError('Geolocation is not supported on this device.');
      return;
    }
    setBusy(true);
    setError(null);
    const startedAtMs = Date.now();
    const expiresAtMs = startedAtMs + durationMinutes * 60 * 1000;

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await setDoc(doc(db, 'locationShares', currentUid), {
            uid: currentUid,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy || 0),
            label: label.trim().slice(0, 100),
            active: true,
            audience,
            sharedWithUids: targetUids,
            durationMinutes,
            startedAtMs,
            expiresAtMs,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to save live location.');
        } finally {
          setBusy(false);
        }
      },
      () => {
        setError('Location permission denied by browser. Nothing was shared.');
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const remainingMinutes = myShare
    ? Math.max(0, Math.ceil((myShare.expiresAtMs - Date.now()) / 60000))
    : 0;

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-purple-200 dark:border-purple-900/60 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Opt-In Temporary Live Location Sharing
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Your location is <span className="font-bold">never</span> exposed automatically. Sharing is
              strictly temporary, visible only to the mutual NEXORA friends you allow, and can be stopped instantly.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {myShare ? (
          <div className="rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border border-emerald-200 dark:border-emerald-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <Radio className="w-4 h-4" />
                {myShare.audience === 'selected'
                  ? `Sharing Live with ${myShare.sharedWithUids?.length || 0} Selected Friend(s)`
                  : `Sharing Live with ${friendUids.length} Mutual Friends`}{' '}
                · {remainingMinutes} min left
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 font-mono">
                {myShare.lat.toFixed(5)}°, {myShare.lng.toFixed(5)}°
                {myShare.label ? ` · "${myShare.label}"` : ''}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenInMaps && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenInMaps({ lat: myShare.lat, lng: myShare.lng, label: myShare.label || 'My Shared Location' })
                  }
                  className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                >
                  Open Map
                </button>
              )}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${myShare.lat},${myShare.lng}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                Google Maps
              </a>
              <button
                type="button"
                onClick={stopSharing}
                disabled={busy}
                className="rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white"
              >
                {busy ? 'Stopping…' : 'Stop Sharing'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Share Duration</label>
                <div className="flex items-center gap-1.5">
                  {[
                    { m: 15, label: '15m' },
                    { m: 60, label: '1h' },
                    { m: 240, label: '4h' },
                    { m: 480, label: '8h' },
                  ].map((opt) => (
                    <button
                      key={opt.m}
                      type="button"
                      onClick={() => setDurationMinutes(opt.m)}
                      className={`flex-1 rounded-xl py-2 text-xs font-bold border ${
                        durationMinutes === opt.m
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Optional Note</label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. At coffee shop, Heading home..."
                  maxLength={100}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Privacy Audience Selector */}
            <div className="space-y-2">
              <label className="block text-[11px] font-semibold text-slate-500">Who Can See My Live Location</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAudience('friends')}
                  className={`rounded-xl py-2 px-3 text-xs font-bold border text-left ${
                    audience === 'friends'
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  All Mutual Friends ({friendUids.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAudience('selected')}
                  className={`rounded-xl py-2 px-3 text-xs font-bold border text-left ${
                    audience === 'selected'
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Selected Friends ({selectedFriendUids.length})
                </button>
              </div>
              {audience === 'selected' && (
                <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2 space-y-1">
                  {friendUids.length === 0 ? (
                    <p className="text-[11px] text-slate-500 py-2 text-center">Add mutual friends first.</p>
                  ) : (
                    friendUids.map((fUid) => {
                      const fp = profilesMap[fUid];
                      const checked = selectedFriendUids.includes(fUid);
                      return (
                        <label
                          key={fUid}
                          className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-900 text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectedFriend(fUid)}
                            className="accent-purple-600"
                          />
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {fp?.displayName || 'NEXORA Friend'}
                            {fp?.username ? ` (@${fp.username})` : ''}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 accent-purple-600"
              />
              <span>
                I explicitly consent to share my current GPS coordinates temporarily with{' '}
                {audience === 'selected'
                  ? `${selectedFriendUids.length} selected friend(s)`
                  : 'my mutual NEXORA friends'}{' '}
                for {durationMinutes >= 60 ? `${durationMinutes / 60} hour(s)` : `${durationMinutes} minutes`}.
              </span>
            </label>

            <button
              type="button"
              onClick={startSharing}
              disabled={busy || !consentChecked}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 px-5 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />}
              Share My Location Temporarily
            </button>
          </div>
        )}
      </div>

      {/* Friends Currently Sharing */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Users className="w-4 h-4 text-purple-500" />
          Mutual Friends Sharing Now ({friendShares.length})
        </div>
        {friendShares.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            None of your mutual friends are currently sharing their live location with you.
          </p>
        ) : (
          <div className="space-y-2">
            {friendShares.map((fs) => {
              const p = profilesMap[fs.uid];
              const minsLeft = Math.max(1, Math.ceil((fs.expiresAtMs - Date.now()) / 60000));
              return (
                <div
                  key={fs.uid}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {p?.displayName || 'Friend'} {p?.username ? `(@${p.username})` : ''}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {fs.label ? `${fs.label} · ` : ''}
                      Expires in {minsLeft} min · {fs.lat.toFixed(4)}°, {fs.lng.toFixed(4)}°
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onOpenInMaps && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInMaps({
                            lat: fs.lat,
                            lng: fs.lng,
                            label: p?.displayName || 'Friend Location',
                          })
                        }
                        className="rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        View
                      </button>
                    )}
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${fs.lat},${fs.lng}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      Directions
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 7. WORLD NEWS (Live Official RSS Feeds)
// ============================================================================
interface NewsArticle {
  title: string;
  link: string;
  description: string;
  pubDate: string;
  source: string;
}

const NEWS_CATEGORIES = ['world', 'technology', 'sports', 'business', 'science'];
const NEWS_COUNTRIES = [
  { code: 'ALL', label: 'Global (BBC)' },
  { code: 'NP', label: 'Nepal (NP)' },
  { code: 'US', label: 'United States (US)' },
  { code: 'IN', label: 'India (IN)' },
  { code: 'GB', label: 'United Kingdom (GB)' },
  { code: 'JP', label: 'Japan (JP)' },
  { code: 'AU', label: 'Australia (AU)' },
  { code: 'CA', label: 'Canada (CA)' },
  { code: 'DE', label: 'Germany (DE)' },
];

export function WorldNewsModule() {
  const [category, setCategory] = useState('world');
  const [country, setCountry] = useState('ALL');
  const [items, setItems] = useState<NewsArticle[]>([]);
  const [source, setSource] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNews = useCallback(async (cat: string, ctry: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = ctry !== 'ALL' ? `country=${encodeURIComponent(ctry)}` : `category=${encodeURIComponent(cat)}`;
      const res = await fetch(`/api/global/news?${qs}`);
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Could not load news.');
      setItems(json.items || []);
      setSource(json.source || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'News feed unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNews(category, country);
  }, [category, country, loadNews]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {NEWS_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCountry('ALL');
                setCategory(cat);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize shrink-0 ${
                country === 'ALL' && category === cat
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
          >
            {NEWS_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void loadNews(category, country)}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-purple-600"
            title="Refresh news"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => void loadNews(category, country)} className="font-bold underline">
            Retry
          </button>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mr-2 text-purple-500" />
          Loading latest headlines…
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((art, i) => (
            <a
              key={`${art.link}-${i}`}
              href={art.link}
              target="_blank"
              rel="noopener noreferrer"
              className="group rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-purple-400 transition-all flex flex-col justify-between gap-2.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-purple-600 dark:text-purple-400">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Newspaper className="w-3 h-3 shrink-0" />
                    {art.source || source}
                  </span>
                  <ExternalLink className="w-3 h-3 opacity-50 group-hover:opacity-100 shrink-0" />
                </div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1.5 group-hover:text-purple-600 dark:group-hover:text-purple-300 line-clamp-2">
                  {art.title}
                </h4>
                {art.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 line-clamp-3">
                    {art.description}
                  </p>
                )}
              </div>
              {art.pubDate && (
                <div className="text-[10px] text-slate-400">
                  {new Date(art.pubDate).toLocaleString()}
                </div>
              )}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 8. EARTH ALERT SYSTEM (USGS Earthquakes + NASA EONET Natural Events)
// ============================================================================
interface EarthquakeItem {
  id: string;
  magnitude: number;
  place: string;
  timeIso: string;
  depthKm: number | null;
  lat: number;
  lon: number;
  tsunami: boolean;
  severity: 'critical' | 'high' | 'moderate';
  url: string;
  source: string;
}

interface NaturalEventItem {
  id: string;
  title: string;
  category: string;
  dateIso: string;
  lat: number | null;
  lon: number | null;
  url: string;
  source: string;
}

export function EarthAlertsModule({
  onOpenInMaps,
  onOpenInEarth,
}: {
  onOpenInMaps?: (c: FocusCoords) => void;
  onOpenInEarth?: (c: FocusCoords) => void;
}) {
  const [tab, setTab] = useState<'quakes' | 'events'>('quakes');
  const [quakes, setQuakes] = useState<EarthquakeItem[]>([]);
  const [events, setEvents] = useState<NaturalEventItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/global/alerts');
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Could not load Earth alerts.');
      setQuakes(json.earthquakes || []);
      setEvents(json.naturalEvents || []);
      setUpdatedAt(json.updatedAt || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Alert feed unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('quakes')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
              tab === 'quakes'
                ? 'bg-gradient-to-r from-rose-600 to-orange-500 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Earthquakes (M2.5+, {quakes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('events')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
              tab === 'events'
                ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            Active Natural Events ({events.length})
          </button>
        </div>
        <button
          type="button"
          onClick={() => void loadAlerts()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && quakes.length === 0 && events.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mr-2 text-rose-500" />
          Fetching live USGS & NASA EONET feeds…
        </div>
      ) : tab === 'quakes' ? (
        <div className="space-y-2.5">
          {quakes.map((q) => {
            const badge =
              q.severity === 'critical'
                ? 'bg-rose-600 text-white'
                : q.severity === 'high'
                ? 'bg-orange-500 text-white'
                : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200';
            return (
              <div
                key={q.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`px-2.5 py-1.5 rounded-xl text-sm font-black shrink-0 ${badge}`}>
                    M{q.magnitude.toFixed(1)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{q.place}</div>
                    <div className="text-[11px] text-slate-500">
                      {new Date(q.timeIso).toLocaleString()}
                      {q.depthKm !== null ? ` · Depth ${q.depthKm.toFixed(1)} km` : ''}
                      {q.tsunami ? ' · ⚠️ Tsunami Alert' : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {onOpenInMaps && (
                    <button
                      type="button"
                      onClick={() => onOpenInMaps({ lat: q.lat, lng: q.lon, label: `M${q.magnitude.toFixed(1)} ${q.place}` })}
                      className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                    >
                      Map
                    </button>
                  )}
                  {onOpenInEarth && (
                    <button
                      type="button"
                      onClick={() => onOpenInEarth({ lat: q.lat, lng: q.lon, label: q.place })}
                      className="rounded-lg bg-purple-600 px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      3D
                    </button>
                  )}
                  <a
                    href={q.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-purple-600 hover:underline px-1"
                  >
                    USGS ↗
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-2.5"
            >
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                  {ev.category} · {ev.source}
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">{ev.title}</div>
                {ev.dateIso && (
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {new Date(ev.dateIso).toLocaleString()}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                {ev.lat !== null && ev.lon !== null && onOpenInMaps && (
                  <button
                    type="button"
                    onClick={() => onOpenInMaps({ lat: ev.lat!, lng: ev.lon!, label: ev.title })}
                    className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                  >
                    View on Map
                  </button>
                )}
                <a
                  href={ev.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-purple-600 hover:underline"
                >
                  Official Source ↗
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <span>Official sources: USGS Earthquake Hazards Program & NASA EONET</span>
        {updatedAt && <span>Updated {new Date(updatedAt).toLocaleTimeString()}</span>}
      </div>
    </div>
  );
}

export { Clock, Compass, Sparkles };
