import type { Express, Request, Response } from 'express';

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  fetchedAt: string;
}

const cache = new Map<string, CacheEntry<unknown>>();
const MAX_CACHE_ENTRIES = 180;

function getCached<T>(key: string): CacheEntry<T> | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry as CacheEntry<T>;
}

function setCached<T>(key: string, data: T, ttlMs: number): string {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  const fetchedAt = new Date().toISOString();
  cache.set(key, { data, expiresAt: Date.now() + ttlMs, fetchedAt });
  return fetchedAt;
}

async function fetchJson<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'NEXORA-Global-Explore/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url: string, timeoutMs = 8000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'NEXORA-Global-Explore/1.0',
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
    });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export interface GeoLocation {
  name: string;
  country: string;
  admin1?: string;
  lat: number;
  lon: number;
  timezone: string;
}

async function resolveLocation(q?: string, latStr?: string, lonStr?: string): Promise<GeoLocation> {
  const latNum = latStr !== undefined ? Number(latStr) : NaN;
  const lonNum = lonStr !== undefined ? Number(lonStr) : NaN;

  if (Number.isFinite(latNum) && Number.isFinite(lonNum) && Math.abs(latNum) <= 90 && Math.abs(lonNum) <= 180) {
    return {
      name: q?.trim() || `${latNum.toFixed(2)}, ${lonNum.toFixed(2)}`,
      country: '',
      lat: latNum,
      lon: lonNum,
      timezone: 'auto',
    };
  }

  const query = (q || 'Kathmandu').trim().slice(0, 100);
  const geoKey = `geo:${query.toLowerCase()}`;
  const cached = getCached<GeoLocation>(geoKey);
  if (cached) return cached.data;

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`;
  const data = await fetchJson<{
    results?: Array<{
      name: string;
      country?: string;
      admin1?: string;
      latitude: number;
      longitude: number;
      timezone?: string;
    }>;
  }>(url);

  const first = data.results?.[0];
  if (!first) {
    throw new Error(`Location "${query}" was not found. Try a major city or country name.`);
  }

  const loc: GeoLocation = {
    name: first.name,
    country: first.country || '',
    admin1: first.admin1,
    lat: first.latitude,
    lon: first.longitude,
    timezone: first.timezone || 'auto',
  };
  setCached(geoKey, loc, 60 * 60 * 1000);
  return loc;
}

const WMO_WEATHER: Record<number, { label: string; kind: string }> = {
  0: { label: 'Clear Sky', kind: 'clear' },
  1: { label: 'Mainly Clear', kind: 'clear' },
  2: { label: 'Partly Cloudy', kind: 'partly' },
  3: { label: 'Overcast', kind: 'cloudy' },
  45: { label: 'Fog', kind: 'fog' },
  48: { label: 'Depositing Rime Fog', kind: 'fog' },
  51: { label: 'Light Drizzle', kind: 'rain' },
  53: { label: 'Moderate Drizzle', kind: 'rain' },
  55: { label: 'Dense Drizzle', kind: 'rain' },
  61: { label: 'Slight Rain', kind: 'rain' },
  63: { label: 'Moderate Rain', kind: 'rain' },
  65: { label: 'Heavy Rain', kind: 'rain' },
  66: { label: 'Freezing Rain', kind: 'snow' },
  67: { label: 'Heavy Freezing Rain', kind: 'snow' },
  71: { label: 'Slight Snow', kind: 'snow' },
  73: { label: 'Moderate Snow', kind: 'snow' },
  75: { label: 'Heavy Snow', kind: 'snow' },
  77: { label: 'Snow Grains', kind: 'snow' },
  80: { label: 'Slight Rain Showers', kind: 'rain' },
  81: { label: 'Moderate Rain Showers', kind: 'rain' },
  82: { label: 'Violent Rain Showers', kind: 'storm' },
  85: { label: 'Snow Showers', kind: 'snow' },
  86: { label: 'Heavy Snow Showers', kind: 'snow' },
  95: { label: 'Thunderstorm', kind: 'storm' },
  96: { label: 'Thunderstorm with Hail', kind: 'storm' },
  99: { label: 'Severe Thunderstorm', kind: 'storm' },
};

function describeWmo(code?: number) {
  if (typeof code !== 'number') return { label: 'Unknown', kind: 'cloudy' };
  return WMO_WEATHER[code] || { label: `Weather Code ${code}`, kind: 'cloudy' };
}

function decodeXml(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssItems(xml: string, defaultSource: string) {
  const items: Array<{
    title: string;
    link: string;
    description: string;
    pubDate: string;
    source: string;
  }> = [];

  const itemRegex = /<item[\s>]([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null && items.length < 24) {
    const block = match[1];
    const getTag = (tag: string) => {
      const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return m ? decodeXml(m[1]) : '';
    };
    const title = getTag('title');
    const link = getTag('link');
    const description = getTag('description').slice(0, 260);
    const pubDate = getTag('pubDate');
    const source = getTag('source') || defaultSource;
    if (title && link && /^https?:\/\//i.test(link)) {
      items.push({ title, link, description, pubDate, source });
    }
  }
  return items;
}

function aqiCategory(aqi: number) {
  if (aqi <= 50) return { level: 'Good', tone: 'emerald', advice: 'Air quality is satisfactory with little or no risk.' };
  if (aqi <= 100) return { level: 'Moderate', tone: 'amber', advice: 'Acceptable air quality; unusually sensitive individuals should limit prolonged outdoor exertion.' };
  if (aqi <= 150) return { level: 'Unhealthy for Sensitive Groups', tone: 'orange', advice: 'Children, older adults, and people with respiratory conditions should reduce heavy outdoor activity.' };
  if (aqi <= 200) return { level: 'Unhealthy', tone: 'red', advice: 'Everyone may begin to experience health effects. Limit outdoor exertion and consider a mask.' };
  if (aqi <= 300) return { level: 'Very Unhealthy', tone: 'purple', advice: 'Health alert: everyone should avoid prolonged outdoor exertion.' };
  return { level: 'Hazardous', tone: 'rose', advice: 'Emergency conditions: stay indoors with filtered air if possible.' };
}

export function registerGlobalRoutes(app: Express) {
  // 1. LIVE WEATHER (Open-Meteo — global current + hourly rain + 7-day forecast)
  app.get('/api/global/weather', async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const lat = typeof req.query.lat === 'string' ? req.query.lat : undefined;
      const lon = typeof req.query.lon === 'string' ? req.query.lon : undefined;
      const loc = await resolveLocation(q, lat, lon);

      const cacheKey = `weather:${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}`;
      const cached = getCached<Record<string, unknown>>(cacheKey);
      if (cached) {
        res.json({ ...cached.data, cached: true, updatedAt: cached.fetchedAt });
        return;
      }

      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,surface_pressure,is_day` +
        `&hourly=temperature_2m,precipitation_probability,precipitation,weather_code` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
        `&timezone=auto&forecast_days=7`;

      const raw = await fetchJson<{
        timezone?: string;
        current?: Record<string, number | string>;
        hourly?: {
          time: string[];
          temperature_2m: number[];
          precipitation_probability: number[];
          precipitation: number[];
          weather_code: number[];
        };
        daily?: {
          time: string[];
          weather_code: number[];
          temperature_2m_max: number[];
          temperature_2m_min: number[];
          sunrise: string[];
          sunset: string[];
          uv_index_max: number[];
          precipitation_sum: number[];
          precipitation_probability_max: number[];
          wind_speed_10m_max: number[];
        };
      }>(url);

      const cur = raw.current || {};
      const wmo = describeWmo(typeof cur.weather_code === 'number' ? cur.weather_code : undefined);
      const hourly = (raw.hourly?.time || []).slice(0, 24).map((t, i) => ({
        time: t,
        tempC: raw.hourly?.temperature_2m?.[i] ?? null,
        rainProb: raw.hourly?.precipitation_probability?.[i] ?? 0,
        precipMm: raw.hourly?.precipitation?.[i] ?? 0,
        ...describeWmo(raw.hourly?.weather_code?.[i]),
      }));
      const daily = (raw.daily?.time || []).map((date, i) => ({
        date,
        maxC: raw.daily?.temperature_2m_max?.[i] ?? null,
        minC: raw.daily?.temperature_2m_min?.[i] ?? null,
        sunrise: raw.daily?.sunrise?.[i] ?? '',
        sunset: raw.daily?.sunset?.[i] ?? '',
        uvMax: raw.daily?.uv_index_max?.[i] ?? null,
        precipSumMm: raw.daily?.precipitation_sum?.[i] ?? 0,
        rainProbMax: raw.daily?.precipitation_probability_max?.[i] ?? 0,
        windMaxKmh: raw.daily?.wind_speed_10m_max?.[i] ?? null,
        ...describeWmo(raw.daily?.weather_code?.[i]),
      }));

      const payload = {
        ok: true,
        source: 'Open-Meteo Live Weather API',
        location: { ...loc, timezone: raw.timezone || loc.timezone },
        current: {
          tempC: cur.temperature_2m ?? null,
          feelsLikeC: cur.apparent_temperature ?? null,
          humidity: cur.relative_humidity_2m ?? null,
          windKmh: cur.wind_speed_10m ?? null,
          windDir: cur.wind_direction_10m ?? null,
          cloudCover: cur.cloud_cover ?? null,
          pressureHpa: cur.surface_pressure ?? null,
          precipitationMm: cur.precipitation ?? 0,
          rainMm: cur.rain ?? 0,
          isDay: cur.is_day === 1,
          condition: wmo.label,
          kind: wmo.kind,
        },
        hourly,
        daily,
      };
      const updatedAt = setCached(cacheKey, payload, 10 * 60 * 1000);
      res.json({ ...payload, cached: false, updatedAt });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not fetch live weather data.',
      });
    }
  });

  // 2. AIR QUALITY (Open-Meteo Air Quality API — global AQI, PM2.5, PM10, gases)
  app.get('/api/global/air-quality', async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const lat = typeof req.query.lat === 'string' ? req.query.lat : undefined;
      const lon = typeof req.query.lon === 'string' ? req.query.lon : undefined;
      const loc = await resolveLocation(q, lat, lon);

      const cacheKey = `aqi:${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}`;
      const cached = getCached<Record<string, unknown>>(cacheKey);
      if (cached) {
        res.json({ ...cached.data, cached: true, updatedAt: cached.fetchedAt });
        return;
      }

      const url =
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.lat}&longitude=${loc.lon}` +
        `&current=us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,dust,uv_index` +
        `&hourly=us_aqi,pm2_5,pm10&timezone=auto&forecast_days=2`;

      const raw = await fetchJson<{
        timezone?: string;
        current?: Record<string, number | string | null>;
        hourly?: {
          time: string[];
          us_aqi: Array<number | null>;
          pm2_5: Array<number | null>;
          pm10: Array<number | null>;
        };
      }>(url);

      const c = raw.current || {};
      const usAqi = typeof c.us_aqi === 'number' ? Math.round(c.us_aqi) : 0;
      const cat = aqiCategory(usAqi);

      const payload = {
        ok: true,
        source: 'Open-Meteo Air Quality API (CAMS / Global)',
        location: { ...loc, timezone: raw.timezone || loc.timezone },
        current: {
          usAqi,
          europeanAqi: typeof c.european_aqi === 'number' ? Math.round(c.european_aqi) : null,
          pm25: c.pm2_5 ?? null,
          pm10: c.pm10 ?? null,
          ozone: c.ozone ?? null,
          no2: c.nitrogen_dioxide ?? null,
          so2: c.sulphur_dioxide ?? null,
          co: c.carbon_monoxide ?? null,
          dust: c.dust ?? null,
          uvIndex: c.uv_index ?? null,
          category: cat.level,
          tone: cat.tone,
          advice: cat.advice,
          alertActive: usAqi > 100,
        },
        hourly: (raw.hourly?.time || []).slice(0, 24).map((t, i) => ({
          time: t,
          usAqi: raw.hourly?.us_aqi?.[i] ?? null,
          pm25: raw.hourly?.pm2_5?.[i] ?? null,
          pm10: raw.hourly?.pm10?.[i] ?? null,
        })),
      };
      const updatedAt = setCached(cacheKey, payload, 15 * 60 * 1000);
      res.json({ ...payload, cached: false, updatedAt });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not fetch live air quality data.',
      });
    }
  });

  // 3. SUNRISE, SUNSET & GOLDEN HOUR (Sunrise-Sunset.org API — live solar astronomy)
  app.get('/api/global/sun', async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const lat = typeof req.query.lat === 'string' ? req.query.lat : undefined;
      const lon = typeof req.query.lon === 'string' ? req.query.lon : undefined;
      const dateParam =
        typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
          ? req.query.date
          : 'today';
      const loc = await resolveLocation(q, lat, lon);

      const cacheKey = `sun:${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}:${dateParam}`;
      const cached = getCached<Record<string, unknown>>(cacheKey);
      if (cached) {
        res.json({ ...cached.data, cached: true, updatedAt: cached.fetchedAt });
        return;
      }

      const url = `https://api.sunrise-sunset.org/json?lat=${loc.lat}&lng=${loc.lon}&date=${dateParam}&formatted=0`;
      const raw = await fetchJson<{
        status: string;
        results?: {
          sunrise: string;
          sunset: string;
          solar_noon: string;
          day_length: number;
          civil_twilight_begin: string;
          civil_twilight_end: string;
          nautical_twilight_begin: string;
          nautical_twilight_end: string;
          astronomical_twilight_begin: string;
          astronomical_twilight_end: string;
        };
      }>(url);

      if (raw.status !== 'OK' || !raw.results) {
        throw new Error('Could not compute sunrise/sunset for this coordinate.');
      }

      const r = raw.results;
      const sunriseMs = Date.parse(r.sunrise);
      const sunsetMs = Date.parse(r.sunset);
      // Approximate photography golden hour (approx. 50 minutes after sunrise & before sunset)
      const goldenMorningEnd = Number.isFinite(sunriseMs)
        ? new Date(sunriseMs + 50 * 60 * 1000).toISOString()
        : r.sunrise;
      const goldenEveningStart = Number.isFinite(sunsetMs)
        ? new Date(sunsetMs - 50 * 60 * 1000).toISOString()
        : r.sunset;

      const payload = {
        ok: true,
        source: 'Sunrise-Sunset Astronomical API',
        location: loc,
        date: dateParam,
        sunrise: r.sunrise,
        sunset: r.sunset,
        solarNoon: r.solar_noon,
        dayLengthSeconds: r.day_length,
        civilTwilightBegin: r.civil_twilight_begin,
        civilTwilightEnd: r.civil_twilight_end,
        goldenHourMorning: { start: r.sunrise, end: goldenMorningEnd },
        goldenHourEvening: { start: goldenEveningStart, end: r.sunset },
      };
      const updatedAt = setCached(cacheKey, payload, 30 * 60 * 1000);
      res.json({ ...payload, cached: false, updatedAt });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not fetch sunrise/sunset data.',
      });
    }
  });

  // 4. EXPLORE WORLD / COUNTRIES (REST Countries v3.1 API)
  app.get('/api/global/countries', async (req: Request, res: Response) => {
    try {
      const q = (typeof req.query.q === 'string' ? req.query.q : '').trim().toLowerCase();
      const region = (typeof req.query.region === 'string' ? req.query.region : 'all').trim().toLowerCase();
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(40, Math.max(6, Number(req.query.pageSize) || 18));

      const cacheKey = 'countries:all:v1';
      let cached = getCached<Array<Record<string, unknown>>>(cacheKey);
      let updatedAt = cached?.fetchedAt || '';

      if (!cached) {
        const raw = await fetchJson<
          [
            { total?: number },
            Array<{
              id: string;
              iso2Code: string;
              name: string;
              region?: { id?: string; value?: string };
              incomeLevel?: { value?: string };
              capitalCity?: string;
              longitude?: string;
              latitude?: string;
            }>
          ]
        >('https://api.worldbank.org/v2/country?format=json&per_page=300', 10000);

        const rows = Array.isArray(raw) && Array.isArray(raw[1]) ? raw[1] : null;
        if (!rows) {
          throw new Error('Unexpected response from World Bank Countries API.');
        }

        const mapRegion = (wbRegion: string): string => {
          const r = wbRegion.toLowerCase();
          if (r.includes('south asia')) return 'Asia';
          if (r.includes('east asia & pacific')) return 'Asia';
          if (r.includes('europe')) return 'Europe';
          if (r.includes('america') || r.includes('caribbean')) return 'Americas';
          if (r.includes('africa')) return 'Africa';
          if (r.includes('middle east')) return 'Asia';
          return 'Other';
        };

        const oceaniaCodes = new Set(['AU', 'NZ', 'FJ', 'PG', 'SB', 'VU', 'WS', 'TO', 'KI', 'FM', 'MH', 'PW', 'NR', 'TV', 'NC', 'PF', 'GU', 'AS', 'MP']);

        const normalized = rows
          .filter((c) => c.region?.id !== 'NA' && /^[A-Z]{2}$/.test(c.iso2Code || '') && c.capitalCity)
          .map((c) => {
            const code = c.iso2Code.toUpperCase();
            const subregion = (c.region?.value || '').trim();
            const region = oceaniaCodes.has(code) ? 'Oceania' : mapRegion(subregion);
            return {
              code,
              name: c.name,
              officialName: c.name,
              capital: c.capitalCity || '—',
              region,
              subregion,
              population: 0,
              areaKm2: 0,
              lat: Number(c.latitude) || 0,
              lon: Number(c.longitude) || 0,
              flagUrl: `https://flagcdn.com/w320/${code.toLowerCase()}.png`,
              languages: c.incomeLevel?.value ? [c.incomeLevel.value] : [],
              currencies: subregion ? [subregion] : [],
              timezone: 'UTC',
              continent: region,
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name));

        updatedAt = setCached(cacheKey, normalized, 12 * 60 * 60 * 1000);
        cached = { data: normalized, expiresAt: Date.now() + 12 * 60 * 60 * 1000, fetchedAt: updatedAt };
      }

      let list = cached.data;
      if (region && region !== 'all') {
        list = list.filter((c) => String(c.region).toLowerCase() === region);
      }
      if (q) {
        list = list.filter(
          (c) =>
            String(c.name).toLowerCase().includes(q) ||
            String(c.capital).toLowerCase().includes(q) ||
            String(c.subregion).toLowerCase().includes(q) ||
            String(c.code).toLowerCase() === q
        );
      }

      const total = list.length;
      const start = (page - 1) * pageSize;
      res.json({
        ok: true,
        source: 'World Bank Countries API',
        total,
        page,
        pageSize,
        hasMore: start + pageSize < total,
        updatedAt,
        items: list.slice(start, start + pageSize),
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not fetch countries directory.',
      });
    }
  });

  // 5. WORLD NEWS (Live official RSS feeds — World, Technology, Sports, Business, Science, Country)
  app.get('/api/global/news', async (req: Request, res: Response) => {
    try {
      const category = (typeof req.query.category === 'string' ? req.query.category : 'world').toLowerCase();
      const country = (typeof req.query.country === 'string' ? req.query.country : '').trim().toUpperCase();

      const feedMap: Record<string, { url: string; source: string }> = {
        world: { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC World News' },
        technology: { url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', source: 'BBC Technology' },
        business: { url: 'https://feeds.bbci.co.uk/news/business/rss.xml', source: 'BBC Business' },
        science: { url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', source: 'BBC Science' },
        sports: { url: 'https://feeds.bbci.co.uk/sport/rss.xml', source: 'BBC Sport' },
      };

      const isCountryCode = /^[A-Z]{2}$/.test(country) && country !== 'ALL';
      const target = isCountryCode
        ? {
            url: `https://news.google.com/rss?hl=en-${country}&gl=${country}&ceid=${country}:en`,
            source: `Google News (${country})`,
          }
        : feedMap[category] || feedMap.world;

      const cacheKey = `news:${isCountryCode ? country : category}`;
      const cached = getCached<{ items: ReturnType<typeof parseRssItems>; source: string }>(cacheKey);
      if (cached) {
        res.json({ ok: true, ...cached.data, cached: true, updatedAt: cached.fetchedAt });
        return;
      }

      const xml = await fetchText(target.url, 8000);
      const items = parseRssItems(xml, target.source);
      const updatedAt = setCached(cacheKey, { items, source: target.source }, 10 * 60 * 1000);
      res.json({ ok: true, source: target.source, items, cached: false, updatedAt });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not fetch live news feed.',
      });
    }
  });

  // 6. EARTH ALERT SYSTEM (Live USGS Earthquakes + NASA EONET Open Natural Events)
  app.get('/api/global/alerts', async (_req: Request, res: Response) => {
    try {
      const cacheKey = 'alerts:global:v1';
      const cached = getCached<Record<string, unknown>>(cacheKey);
      if (cached) {
        res.json({ ...cached.data, cached: true, updatedAt: cached.fetchedAt });
        return;
      }

      const [usgsRes, eonetRes] = await Promise.allSettled([
        fetchJson<{
          metadata?: { generated?: number; title?: string };
          features?: Array<{
            id: string;
            properties: {
              mag: number | null;
              place: string;
              time: number;
              url: string;
              tsunami: number;
              alert: string | null;
              title: string;
            };
            geometry: { coordinates: [number, number, number] };
          }>;
        }>('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', 8000),
        fetchJson<{
          events?: Array<{
            id: string;
            title: string;
            link?: string;
            categories?: Array<{ id: string; title: string }>;
            sources?: Array<{ id: string; url: string }>;
            geometry?: Array<{ date: string; coordinates: number[] }>;
          }>;
        }>('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=25', 8000),
      ]);

      const earthquakes =
        usgsRes.status === 'fulfilled'
          ? (usgsRes.value.features || []).slice(0, 30).map((f) => ({
              id: f.id,
              magnitude: f.properties.mag ?? 0,
              place: f.properties.place || 'Unknown region',
              title: f.properties.title,
              timeMs: f.properties.time,
              timeIso: new Date(f.properties.time).toISOString(),
              depthKm: f.geometry?.coordinates?.[2] ?? null,
              lat: f.geometry?.coordinates?.[1] ?? 0,
              lon: f.geometry?.coordinates?.[0] ?? 0,
              tsunami: f.properties.tsunami === 1,
              severity:
                (f.properties.mag ?? 0) >= 6
                  ? 'critical'
                  : (f.properties.mag ?? 0) >= 4.5
                  ? 'high'
                  : 'moderate',
              url: f.properties.url,
              source: 'USGS Earthquake Hazards Program',
            }))
          : [];

      const naturalEvents =
        eonetRes.status === 'fulfilled'
          ? (eonetRes.value.events || []).map((ev) => {
              const latestGeo = ev.geometry?.[ev.geometry.length - 1];
              const coords = Array.isArray(latestGeo?.coordinates) ? latestGeo.coordinates : [];
              const lon = typeof coords[0] === 'number' ? coords[0] : null;
              const lat = typeof coords[1] === 'number' ? coords[1] : null;
              return {
                id: ev.id,
                title: ev.title,
                category: ev.categories?.[0]?.title || 'Natural Event',
                dateIso: latestGeo?.date || '',
                lat,
                lon,
                url: ev.sources?.[0]?.url || ev.link || 'https://eonet.gsfc.nasa.gov/',
                source: `NASA EONET (${ev.sources?.[0]?.id || 'Official'})`,
              };
            })
          : [];

      const payload = {
        ok: true,
        earthquakes,
        naturalEvents,
        sources: {
          usgsOk: usgsRes.status === 'fulfilled',
          eonetOk: eonetRes.status === 'fulfilled',
        },
      };
      const updatedAt = setCached(cacheKey, payload, 5 * 60 * 1000);
      res.json({ ...payload, cached: false, updatedAt });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not fetch Earth alert feeds.',
      });
    }
  });

  // 7. GLOBAL GEOCODING SEARCH (Open-Meteo Geocoding API — instant city/country lookup)
  app.get('/api/global/geocode', async (req: Request, res: Response) => {
    try {
      const q = (typeof req.query.q === 'string' ? req.query.q : '').trim().slice(0, 100);
      if (q.length < 2) {
        res.json({ ok: true, results: [], updatedAt: new Date().toISOString() });
        return;
      }
      const cacheKey = `geocode:list:${q.toLowerCase()}`;
      const cached = getCached<Array<Record<string, unknown>>>(cacheKey);
      if (cached) {
        res.json({ ok: true, results: cached.data, cached: true, updatedAt: cached.fetchedAt });
        return;
      }

      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=en&format=json`;
      const raw = await fetchJson<{
        results?: Array<{
          id: number;
          name: string;
          country?: string;
          country_code?: string;
          admin1?: string;
          latitude: number;
          longitude: number;
          population?: number;
          timezone?: string;
        }>;
      }>(url);

      const results = (raw.results || []).map((r) => ({
        id: r.id,
        name: r.name,
        country: r.country || '',
        countryCode: r.country_code || '',
        admin1: r.admin1 || '',
        lat: r.latitude,
        lon: r.longitude,
        population: r.population ?? null,
        timezone: r.timezone || 'UTC',
      }));
      const updatedAt = setCached(cacheKey, results, 60 * 60 * 1000);
      res.json({ ok: true, source: 'Open-Meteo Geocoding API', results, cached: false, updatedAt });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not search global locations.',
      });
    }
  });

  // 8. LIVE ISS TRACKER (WhereTheISS.at with Open-Notify fallback)
  app.get('/api/global/iss', async (_req: Request, res: Response) => {
    try {
      const cacheKey = 'space:iss:live';
      const cached = getCached<Record<string, unknown>>(cacheKey);
      if (cached) {
        res.json({ ...cached.data, cached: true, updatedAt: cached.fetchedAt });
        return;
      }

      let issPayload: {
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
      } | null = null;

      try {
        const primary = await fetchJson<{
          name?: string;
          id?: number;
          latitude: number;
          longitude: number;
          altitude?: number;
          velocity?: number;
          visibility?: string;
          footprint?: number;
          timestamp?: number;
        }>('https://api.wheretheiss.at/v1/satellites/25544', 6000);

        if (Number.isFinite(primary.latitude) && Number.isFinite(primary.longitude)) {
          issPayload = {
            name: (primary.name || 'iss').toUpperCase() + ' (ZARYA)',
            noradId: primary.id || 25544,
            lat: Number(primary.latitude),
            lon: Number(primary.longitude),
            altitudeKm: typeof primary.altitude === 'number' ? Number(primary.altitude.toFixed(1)) : null,
            velocityKmh: typeof primary.velocity === 'number' ? Math.round(primary.velocity) : null,
            visibility: primary.visibility || 'orbital',
            footprintKm: typeof primary.footprint === 'number' ? Math.round(primary.footprint) : null,
            timestampMs: (primary.timestamp ? primary.timestamp * 1000 : Date.now()),
            source: 'WhereTheISS.at Real-Time Telemetry API',
          };
        }
      } catch {
        const fallback = await fetchJson<{
          timestamp?: number;
          iss_position?: { latitude: string; longitude: string };
        }>('http://api.open-notify.org/iss-now.json', 6000);
        const lat = Number(fallback.iss_position?.latitude);
        const lon = Number(fallback.iss_position?.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          issPayload = {
            name: 'ISS (ZARYA)',
            noradId: 25544,
            lat,
            lon,
            altitudeKm: null,
            velocityKmh: null,
            visibility: 'orbital',
            footprintKm: null,
            timestampMs: (fallback.timestamp ? fallback.timestamp * 1000 : Date.now()),
            source: 'Open-Notify Live ISS Position API',
          };
        }
      }

      if (!issPayload) {
        throw new Error('ISS orbital telemetry is temporarily unreachable.');
      }

      const payload = { ok: true, source: issPayload.source, iss: issPayload };
      const updatedAt = setCached(cacheKey, payload, 8 * 1000);
      res.json({ ...payload, cached: false, updatedAt });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to fetch live ISS position.',
      });
    }
  });

  // 9. LIVE GLOBAL WEATHER RADAR & ATMOSPHERIC SECTORS (RainViewer + Open-Meteo multi-point)
  app.get('/api/global/weather/radar', async (_req: Request, res: Response) => {
    try {
      const cacheKey = 'weather:radar:sectors:v1';
      const cached = getCached<Record<string, unknown>>(cacheKey);
      if (cached) {
        res.json({ ...cached.data, cached: true, updatedAt: cached.fetchedAt });
        return;
      }

      const anchors = [
        { id: 'kathmandu', label: 'Kathmandu', lat: 27.72, lon: 85.32 },
        { id: 'tokyo', label: 'Tokyo', lat: 35.68, lon: 139.65 },
        { id: 'london', label: 'London', lat: 51.51, lon: -0.13 },
        { id: 'newyork', label: 'New York', lat: 40.71, lon: -74.01 },
        { id: 'dubai', label: 'Dubai', lat: 25.2, lon: 55.27 },
        { id: 'sydney', label: 'Sydney', lat: -33.87, lon: 151.21 },
        { id: 'saopaulo', label: 'Sao Paulo', lat: -23.55, lon: -46.63 },
        { id: 'nairobi', label: 'Nairobi', lat: -1.29, lon: 36.82 },
        { id: 'singapore', label: 'Singapore', lat: 1.35, lon: 103.82 },
        { id: 'reykjavik', label: 'Reykjavik', lat: 64.15, lon: -21.94 },
        { id: 'cairo', label: 'Cairo', lat: 30.04, lon: 31.24 },
        { id: 'losangeles', label: 'Los Angeles', lat: 34.05, lon: -118.24 },
      ];

      const lats = anchors.map((a) => a.lat).join(',');
      const lons = anchors.map((a) => a.lon).join(',');
      const meteoUrl =
        `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}` +
        `&current=temperature_2m,precipitation,rain,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,relative_humidity_2m`;

      const [rvRes, meteoRes] = await Promise.allSettled([
        fetchJson<{
          host?: string;
          radar?: { past?: Array<{ time: number; path: string }>; nowcast?: Array<{ time: number; path: string }> };
          satellite?: { infrared?: Array<{ time: number; path: string }> };
        }>('https://api.rainviewer.com/public/weather-maps.json', 6000),
        fetchJson<
          Array<{
            current?: {
              temperature_2m?: number;
              precipitation?: number;
              weather_code?: number;
              cloud_cover?: number;
              wind_speed_10m?: number;
              wind_direction_10m?: number;
              relative_humidity_2m?: number;
            };
          }>
        >(meteoUrl, 8000),
      ]);

      let radarHost = 'https://tilecache.rainviewer.com';
      let latestRadarTimeIso: string | null = null;
      let latestRadarPath: string | null = null;
      let satelliteInfraredTimeIso: string | null = null;

      if (rvRes.status === 'fulfilled' && rvRes.value) {
        if (rvRes.value.host) radarHost = rvRes.value.host;
        const past = rvRes.value.radar?.past || [];
        const latest = past[past.length - 1];
        if (latest) {
          latestRadarTimeIso = new Date(latest.time * 1000).toISOString();
          latestRadarPath = latest.path;
        }
        const ir = rvRes.value.satellite?.infrared || [];
        const latestIr = ir[ir.length - 1];
        if (latestIr) {
          satelliteInfraredTimeIso = new Date(latestIr.time * 1000).toISOString();
        }
      }

      const meteoArr = meteoRes.status === 'fulfilled' && Array.isArray(meteoRes.value) ? meteoRes.value : [];
      const sectors = anchors.map((a, idx) => {
        const cur = meteoArr[idx]?.current || {};
        const wmo = describeWmo(typeof cur.weather_code === 'number' ? cur.weather_code : undefined);
        return {
          ...a,
          tempC: typeof cur.temperature_2m === 'number' ? Math.round(cur.temperature_2m) : null,
          windKmh: typeof cur.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m) : null,
          windDir: typeof cur.wind_direction_10m === 'number' ? Math.round(cur.wind_direction_10m) : null,
          cloudCover: typeof cur.cloud_cover === 'number' ? Math.round(cur.cloud_cover) : null,
          precipMm: typeof cur.precipitation === 'number' ? cur.precipitation : 0,
          humidity: typeof cur.relative_humidity_2m === 'number' ? Math.round(cur.relative_humidity_2m) : null,
          condition: wmo.label,
          kind: wmo.kind,
        };
      });

      const payload = {
        ok: true,
        source: 'RainViewer Weather Radar API & Open-Meteo Global Station Matrix',
        radarHost,
        latestRadarTimeIso,
        latestRadarPath,
        satelliteInfraredTimeIso,
        sectors,
      };
      const updatedAt = setCached(cacheKey, payload, 5 * 60 * 1000);
      res.json({ ...payload, cached: false, updatedAt });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to load weather radar layers.',
      });
    }
  });

  // 10. NASA SPACE EXPLORER (NASA Image & Video Library + optional APOD)
  app.get('/api/global/space', async (req: Request, res: Response) => {
    try {
      const topicRaw = (typeof req.query.q === 'string' ? req.query.q : 'earth from space').trim().slice(0, 80);
      const topic = topicRaw || 'earth from space';
      const cacheKey = `space:nasa:${topic.toLowerCase()}`;
      const cached = getCached<Record<string, unknown>>(cacheKey);
      if (cached) {
        res.json({ ...cached.data, cached: true, updatedAt: cached.fetchedAt });
        return;
      }

      const nasaKey = process.env.NASA_API_KEY || 'DEMO_KEY';
      const [galleryRes, apodRes] = await Promise.allSettled([
        fetchJson<{
          collection?: {
            items?: Array<{
              data?: Array<{
                nasa_id?: string;
                title?: string;
                description?: string;
                date_created?: string;
                center?: string;
                photographer?: string;
                keywords?: string[];
              }>;
              links?: Array<{ href?: string; rel?: string; render?: string }>;
            }>;
          };
        }>(`https://images-api.nasa.gov/search?q=${encodeURIComponent(topic)}&media_type=image&page_size=12`, 9000),
        fetchJson<{
          title?: string;
          explanation?: string;
          date?: string;
          url?: string;
          hdurl?: string;
          media_type?: string;
          copyright?: string;
        }>(`https://api.nasa.gov/planetary/apod?api_key=${encodeURIComponent(nasaKey)}`, 6000),
      ]);

      const gallery =
        galleryRes.status === 'fulfilled'
          ? (galleryRes.value.collection?.items || [])
              .map((item) => {
                const meta = item.data?.[0];
                const imgLink = item.links?.find((l) => l.render === 'image' || l.rel === 'preview')?.href || '';
                if (!meta?.title || !imgLink) return null;
                return {
                  id: meta.nasa_id || meta.title.slice(0, 32),
                  title: meta.title,
                  description: (meta.description || '').slice(0, 260),
                  dateCreated: meta.date_created || '',
                  center: meta.center || 'NASA',
                  imageUrl: imgLink,
                  keywords: (meta.keywords || []).slice(0, 4),
                };
              })
              .filter((x): x is NonNullable<typeof x> => Boolean(x))
          : [];

      const apod =
        apodRes.status === 'fulfilled' && apodRes.value?.title
          ? {
              title: apodRes.value.title,
              explanation: (apodRes.value.explanation || '').slice(0, 420),
              date: apodRes.value.date || '',
              url: apodRes.value.url || '',
              hdurl: apodRes.value.hdurl || '',
              mediaType: apodRes.value.media_type || 'image',
              copyright: apodRes.value.copyright || 'NASA / Public Domain',
            }
          : null;

      if (gallery.length === 0 && !apod) {
        throw new Error('NASA imagery archive did not return items for this query.');
      }

      const payload = {
        ok: true,
        source: 'NASA Image & Video Library + NASA APOD API',
        topic,
        apod,
        gallery,
      };
      const updatedAt = setCached(cacheKey, payload, 20 * 60 * 1000);
      res.json({ ...payload, cached: false, updatedAt });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to fetch NASA space imagery.',
      });
    }
  });
}
