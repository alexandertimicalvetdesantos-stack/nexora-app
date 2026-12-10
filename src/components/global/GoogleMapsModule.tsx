import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Bike,
  Bus,
  Car,
  Compass,
  Footprints,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  RotateCw,
  Ruler,
  Search,
  Star,
  TrafficCone,
  Undo2,
  X,
} from 'lucide-react';

export interface FocusCoords {
  lat: number;
  lng: number;
  label?: string;
}

interface PlaceResult {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  ratingCount?: number;
  primaryType?: string;
}

interface MapOverlayHandle {
  setMap: (map: unknown) => void;
}

interface PlacePredictionLike {
  placeId: string;
  mainText?: { text?: string };
  secondaryText?: { text?: string };
  text?: { text?: string };
  toPlace: () => {
    id?: string;
    displayName?: string;
    formattedAddress?: string;
    location?: { lat: () => number; lng: () => number };
    rating?: number | null;
    userRatingCount?: number | null;
    primaryTypeDisplayName?: string | null;
    fetchFields: (opts: { fields: string[] }) => Promise<unknown>;
  };
}

interface SuggestionItem {
  placeId: string;
  mainText: string;
  secondaryText: string;
  raw: PlacePredictionLike;
}

type TravelModeKey = 'DRIVING' | 'WALKING' | 'BICYCLING' | 'TRANSIT';
type MapTypeKey = 'roadmap' | 'satellite' | 'hybrid' | 'terrain';

const NEARBY_CATEGORIES = [
  { id: 'tourist_attraction', label: 'Landmarks' },
  { id: 'restaurant', label: 'Restaurants' },
  { id: 'cafe', label: 'Cafes' },
  { id: 'park', label: 'Parks' },
  { id: 'lodging', label: 'Hotels' },
  { id: 'hospital', label: 'Hospitals' },
];

const DEFAULT_CENTER = { lat: 27.7172, lng: 85.324 }; // Kathmandu, Nepal

function isQuotaError(err: unknown): boolean {
  const text = String(
    err instanceof Error ? `${err.name} ${err.message}` : JSON.stringify(err ?? '')
  );
  return /429|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|OverQuota|QuotaExceeded|quota/i.test(text);
}

function dispatchQuotaExceeded() {
  try {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  } catch {
    // Ignore dispatch errors
  }
}

function formatDistance(meters?: number | null): string {
  if (!meters || !Number.isFinite(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatDuration(durationVal: unknown): string {
  if (typeof durationVal === 'number' && Number.isFinite(durationVal)) {
    const mins = Math.round(durationVal / 60);
    if (mins < 60) return `${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h} hr ${m} min` : `${h} hr`;
  }
  if (typeof durationVal === 'string') {
    const match = durationVal.match(/^(\d+(?:\.\d+)?)s$/);
    if (match) return formatDuration(Number(match[1]));
    return durationVal;
  }
  return '—';
}

function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sLat1 = (a.lat * Math.PI) / 180;
  const sLat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(sLat1) * Math.cos(sLat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

interface InnerMapProps {
  focusLat: number | null;
  focusLng: number | null;
  focusLabel: string;
}

function InnerGoogleMapsExperience({ focusLat, focusLng, focusLabel }: InnerMapProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');

  const [mapType, setMapType] = useState<MapTypeKey>('roadmap');
  const [showTraffic, setShowTraffic] = useState(false);

  // Search state
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<PlaceResult | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  // Nearby state
  const [nearbyCategory, setNearbyCategory] = useState<string | null>(null);
  const [nearbyPlaces, setNearbyPlaces] = useState<PlaceResult[]>([]);
  const [loadingNearby, setLoadingNearby] = useState(false);
  const [activeInfoId, setActiveInfoId] = useState<string | null>(null);

  // Directions state
  const [showDirections, setShowDirections] = useState(false);
  const [originText, setOriginText] = useState('');
  const [destinationText, setDestinationText] = useState('');
  const [travelMode, setTravelMode] = useState<TravelModeKey>('DRIVING');
  const [routing, setRouting] = useState(false);
  const [routeSummary, setRouteSummary] = useState<{
    distance: string;
    duration: string;
    startLabel: string;
    endLabel: string;
    mode: TravelModeKey;
  } | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Distance measurement & 3D tilt/heading state
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<Array<{ lat: number; lng: number }>>([]);
  const [tilt3D, setTilt3D] = useState(false);

  // Imperative refs (never store Google Maps SDK instances in React state)
  const sessionTokenRef = useRef<unknown>(null);
  const trafficLayerRef = useRef<MapOverlayHandle | null>(null);
  const routePolylinesRef = useRef<MapOverlayHandle[]>([]);
  const measurePolylineRef = useRef<MapOverlayHandle | null>(null);
  const searchTimerRef = useRef<number | null>(null);

  const clearRoutePolylines = useCallback(() => {
    for (const poly of routePolylinesRef.current) {
      poly.setMap(null);
    }
    routePolylinesRef.current = [];
  }, []);

  // Cleanup imperative overlays on unmount
  useEffect(() => {
    return () => {
      if (trafficLayerRef.current) {
        trafficLayerRef.current.setMap(null);
        trafficLayerRef.current = null;
      }
      if (measurePolylineRef.current) {
        measurePolylineRef.current.setMap(null);
        measurePolylineRef.current = null;
      }
      clearRoutePolylines();
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    };
  }, [clearRoutePolylines]);

  // Draw or clear interactive geodesic measurement polyline
  useEffect(() => {
    if (!map || !mapsLib) return;
    if (measurePolylineRef.current) {
      measurePolylineRef.current.setMap(null);
      measurePolylineRef.current = null;
    }
    if (measurePoints.length >= 2) {
      const poly = new mapsLib.Polyline({
        path: measurePoints,
        geodesic: true,
        strokeColor: '#f97316',
        strokeOpacity: 0.95,
        strokeWeight: 4,
        map,
      });
      measurePolylineRef.current = poly as unknown as MapOverlayHandle;
    }
  }, [map, mapsLib, measurePoints]);

  // Sync 3D Tilt with map instance
  useEffect(() => {
    if (!map) return;
    try {
      map.setTilt(tilt3D ? 45 : 0);
    } catch {
      // Ignore if current zoom/mapType does not support 45deg tilt
    }
  }, [map, tilt3D]);

  // Toggle live traffic layer
  useEffect(() => {
    if (!map || !mapsLib) return;
    if (showTraffic) {
      if (!trafficLayerRef.current) {
        trafficLayerRef.current = new mapsLib.TrafficLayer() as unknown as MapOverlayHandle;
      }
      trafficLayerRef.current?.setMap(map);
    } else if (trafficLayerRef.current) {
      trafficLayerRef.current.setMap(null);
    }
  }, [map, mapsLib, showTraffic]);

  // Respond to external focus coordinates (e.g. from Explore World, Earth Alerts, Live Location)
  useEffect(() => {
    if (!map || focusLat === null || focusLng === null) return;
    map.panTo({ lat: focusLat, lng: focusLng });
    map.setZoom(11);
    const label = focusLabel || `${focusLat.toFixed(4)}, ${focusLng.toFixed(4)}`;
    setSelectedPlace({
      id: `focus-${focusLat}-${focusLng}`,
      name: label,
      address: `${focusLat.toFixed(4)}°, ${focusLng.toFixed(4)}°`,
      lat: focusLat,
      lng: focusLng,
    });
    setActiveInfoId(`focus-${focusLat}-${focusLng}`);
    setDestinationText(label);
  }, [map, focusLat, focusLng, focusLabel]);

  // Debounced Places API (New) AutocompleteSuggestion
  useEffect(() => {
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    const trimmed = query.trim();
    if (!placesLib || trimmed.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    searchTimerRef.current = window.setTimeout(async () => {
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const center = map?.getCenter();
        const request = {
          input: trimmed,
          sessionToken: sessionTokenRef.current,
          ...(center ? { locationBias: { center: center.toJSON(), radius: 50000 } } : {}),
        };
        const { suggestions: rawList } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(request as never);

        const mapped: SuggestionItem[] = ((rawList ?? []) as Array<{ placePrediction?: PlacePredictionLike }>)
          .filter((s) => Boolean(s.placePrediction))
          .slice(0, 6)
          .map((s) => {
            const pred = s.placePrediction!;
            return {
              placeId: pred.placeId,
              mainText: pred.mainText?.text || pred.text?.text || trimmed,
              secondaryText: pred.secondaryText?.text || '',
              raw: pred,
            };
          });
        setSuggestions(mapped);
        setStatusError(null);
      } catch (err) {
        if (isQuotaError(err)) dispatchQuotaExceeded();
        setSuggestions([]);
        setStatusError('Could not load place suggestions right now. Please try again.');
      } finally {
        setSearching(false);
      }
    }, 280);
  }, [query, placesLib, map]);

  const handleSelectSuggestion = async (item: SuggestionItem) => {
    setSuggestions([]);
    setQuery(item.mainText);
    setStatusError(null);
    try {
      const place = item.raw.toPlace();
      await place.fetchFields({
        fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'userRatingCount', 'primaryTypeDisplayName'],
      });
      // Reset session token after place selection
      sessionTokenRef.current = null;
      if (!place.location) {
        setStatusError('Location coordinates were not returned for this place.');
        return;
      }
      const lat = place.location.lat();
      const lng = place.location.lng();
      const result: PlaceResult = {
        id: place.id || item.placeId,
        name: place.displayName || item.mainText,
        address: place.formattedAddress || item.secondaryText,
        lat,
        lng,
        rating: place.rating ?? undefined,
        ratingCount: place.userRatingCount ?? undefined,
        primaryType: place.primaryTypeDisplayName ?? undefined,
      };
      setSelectedPlace(result);
      setActiveInfoId(result.id);
      setDestinationText(result.name);
      map?.panTo({ lat, lng });
      map?.setZoom(14);
    } catch (err) {
      if (isQuotaError(err)) dispatchQuotaExceeded();
      setStatusError('Unable to fetch place details. Please try another search.');
    }
  };

  const handleSearchNearby = async (categoryId: string) => {
    if (!placesLib || !map) return;
    if (nearbyCategory === categoryId) {
      setNearbyCategory(null);
      setNearbyPlaces([]);
      return;
    }
    const center = map.getCenter();
    if (!center) return;

    setNearbyCategory(categoryId);
    setLoadingNearby(true);
    setStatusError(null);
    try {
      const { places } = await placesLib.Place.searchNearby({
        fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'userRatingCount', 'primaryTypeDisplayName'],
        locationRestriction: {
          center: center.toJSON(),
          radius: 4000,
        },
        includedPrimaryTypes: [categoryId],
        maxResultCount: 10,
      });

      const results: PlaceResult[] = (
        (places ?? []) as Array<{
          id: string;
          displayName?: string;
          formattedAddress?: string;
          location?: { lat: () => number; lng: () => number };
          rating?: number | null;
          userRatingCount?: number | null;
          primaryTypeDisplayName?: string | null;
        }>
      )
        .filter((p) => Boolean(p.location))
        .map((p) => ({
          id: p.id,
          name: p.displayName || 'Place',
          address: p.formattedAddress || '',
          lat: p.location!.lat(),
          lng: p.location!.lng(),
          rating: p.rating ?? undefined,
          ratingCount: p.userRatingCount ?? undefined,
          primaryType: p.primaryTypeDisplayName ?? undefined,
        }));
      setNearbyPlaces(results);
      if (results.length === 0) {
        setStatusError('No nearby places found in this map area. Try panning or zooming out.');
      }
    } catch (err) {
      if (isQuotaError(err)) dispatchQuotaExceeded();
      setNearbyPlaces([]);
      setStatusError('Nearby place search failed. Please check your connection and try again.');
    } finally {
      setLoadingNearby(false);
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setStatusError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    setStatusError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(coords);
        map?.panTo(coords);
        map?.setZoom(14);
        if (!originText) {
          setOriginText(`${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`);
        }
        setLocating(false);
      },
      () => {
        setStatusError('Location permission denied or unavailable.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const resolveTextToLatLng = async (text: string): Promise<{ lat: number; lng: number; label: string } | null> => {
    const trimmed = text.trim();
    const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      return { lat: Number(coordMatch[1]), lng: Number(coordMatch[2]), label: trimmed };
    }
    if (!placesLib) return null;
    const { places } = await placesLib.Place.searchByText({
      textQuery: trimmed,
      fields: ['displayName', 'location'],
      maxResultCount: 1,
    });
    const first = places?.[0];
    if (!first?.location) return null;
    return {
      lat: first.location.lat(),
      lng: first.location.lng(),
      label: first.displayName || trimmed,
    };
  };

  const handleComputeRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!routesLib || !map) return;
    if (!originText.trim() || !destinationText.trim()) {
      setRouteError('Enter both an origin and destination.');
      return;
    }

    setRouting(true);
    setRouteError(null);
    clearRoutePolylines();

    try {
      const [origin, dest] = await Promise.all([
        resolveTextToLatLng(originText),
        resolveTextToLatLng(destinationText),
      ]);
      if (!origin || !dest) {
        setRouteError('Could not locate origin or destination. Try a more specific city or address.');
        setRouting(false);
        return;
      }

      // Routes API (New): Route.computeRoutes()
      const routesAny = routesLib as unknown as {
        Route?: {
          computeRoutes: (req: Record<string, unknown>) => Promise<{
            routes?: Array<{
              distanceMeters?: number;
              duration?: unknown;
              durationMillis?: number;
              path?: unknown[];
              viewport?: unknown;
              createPolylines?: (opts?: Record<string, unknown>) => MapOverlayHandle[];
            }>;
          }>;
        };
      };

      if (!routesAny.Route?.computeRoutes) {
        setRouteError('Routes API library is still loading. Please try again in a moment.');
        setRouting(false);
        return;
      }

      const modeMap: Record<TravelModeKey, string> = {
        DRIVING: 'DRIVING',
        WALKING: 'WALKING',
        BICYCLING: 'BICYCLING',
        TRANSIT: 'TRANSIT',
      };

      const { routes } = await routesAny.Route.computeRoutes({
        origin: { location: { lat: origin.lat, lng: origin.lng } },
        destination: { location: { lat: dest.lat, lng: dest.lng } },
        travelMode: modeMap[travelMode],
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });

      const primary = routes?.[0];
      if (!primary) {
        setRouteError('No route found between these locations for the selected travel mode.');
        setRouting(false);
        return;
      }

      if (typeof primary.createPolylines === 'function') {
        const polylines = primary.createPolylines({
          polylineOptions: {
            strokeColor: '#9333ea',
            strokeOpacity: 0.92,
            strokeWeight: 6,
          },
        });
        for (const poly of polylines) {
          poly.setMap(map);
        }
        routePolylinesRef.current = polylines;
      } else if (primary.path && primary.path.length > 0 && mapsLib) {
        const poly = new mapsLib.Polyline({
          path: primary.path,
          strokeColor: '#9333ea',
          strokeOpacity: 0.92,
          strokeWeight: 6,
          map,
        });
        routePolylinesRef.current = [poly];
      }

      if (primary.viewport) {
        map.fitBounds(primary.viewport as never, 64);
      } else if (coreLib?.LatLngBounds) {
        const bounds = new coreLib.LatLngBounds();
        bounds.extend({ lat: origin.lat, lng: origin.lng });
        bounds.extend({ lat: dest.lat, lng: dest.lng });
        map.fitBounds(bounds, 64);
      }

      const durSecs =
        typeof primary.durationMillis === 'number'
          ? primary.durationMillis / 1000
          : primary.duration;

      setRouteSummary({
        distance: formatDistance(primary.distanceMeters),
        duration: formatDuration(durSecs),
        startLabel: origin.label,
        endLabel: dest.label,
        mode: travelMode,
      });
    } catch (err) {
      if (isQuotaError(err)) dispatchQuotaExceeded();
      setRouteError('Could not calculate route. Try Driving mode or closer locations.');
    } finally {
      setRouting(false);
    }
  };

  const activePlace =
    selectedPlace?.id === activeInfoId
      ? selectedPlace
      : nearbyPlaces.find((p) => p.id === activeInfoId) || null;

  return (
    <div className="space-y-4">
      {/* Top Search & Quick Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 relative">
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-sm focus-within:ring-2 focus-within:ring-purple-500">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search countries, cities, landmarks, or addresses..."
              className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            {searching && <Loader2 className="w-4 h-4 animate-spin text-purple-500 shrink-0" />}
            {query && !searching && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSuggestions([]);
                }}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {suggestions.length > 0 && (
            <div className="absolute z-30 mt-1.5 w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
              {suggestions.map((s) => (
                <button
                  key={s.placeId}
                  type="button"
                  onClick={() => handleSelectSuggestion(s)}
                  className="w-full flex items-start gap-2.5 px-4 py-2.5 text-left hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors border-b last:border-b-0 border-slate-100 dark:border-slate-800"
                >
                  <MapPin className="w-4 h-4 text-purple-500 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {s.mainText}
                    </div>
                    {s.secondaryText && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {s.secondaryText}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDirections((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all ${
              showDirections
                ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-purple-400'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            Directions
          </button>

          <button
            type="button"
            onClick={() => setShowTraffic((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all ${
              showTraffic
                ? 'bg-orange-500 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-orange-400'
            }`}
          >
            <TrafficCone className="w-3.5 h-3.5" />
            Traffic
          </button>

          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-purple-400 disabled:opacity-60"
          >
            {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LocateFixed className="w-3.5 h-3.5" />}
            My Location
          </button>

          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5">
            <Layers className="w-3.5 h-3.5 text-slate-400 ml-1" />
            <select
              value={mapType}
              onChange={(e) => setMapType(e.target.value as MapTypeKey)}
              className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none pr-1"
              aria-label="Map type"
            >
              <option value="roadmap">Street / Roadmap</option>
              <option value="satellite">Satellite</option>
              <option value="hybrid">Hybrid</option>
              <option value="terrain">Terrain</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setMeasureMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
              measureMode
                ? 'bg-gradient-to-r from-orange-500 to-pink-500 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-orange-400'
            }`}
            title="Measure distance by tapping points on the map"
          >
            <Ruler className="w-3.5 h-3.5" />
            Measure
          </button>

          <button
            type="button"
            onClick={() => setTilt3D((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
              tilt3D
                ? 'bg-purple-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-purple-400'
            }`}
            title="Toggle 45° 3D tilt angle"
          >
            3D Tilt
          </button>

          {tilt3D && (
            <button
              type="button"
              onClick={() => map?.setHeading(((map.getHeading?.() || 0) + 45) % 360)}
              className="inline-flex items-center gap-1 rounded-xl px-3 py-2.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-purple-400"
              title="Rotate map heading 45°"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Distance Measurement Bar */}
      {(measureMode || measurePoints.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-orange-200 dark:border-orange-900/60 bg-orange-50/80 dark:bg-orange-950/30 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
            <Ruler className="w-4 h-4 text-orange-500 shrink-0" />
            {measurePoints.length === 0 ? (
              <span>Tap two or more points on the map to measure geodesic distance.</span>
            ) : (
              <span>
                <span className="font-bold">{measurePoints.length}</span> point{measurePoints.length > 1 ? 's' : ''} ·{' '}
                <span className="font-black text-orange-600 dark:text-orange-400">
                  {(() => {
                    let meters = 0;
                    for (let i = 1; i < measurePoints.length; i++) {
                      meters += haversineMeters(measurePoints[i - 1], measurePoints[i]);
                    }
                    const km = meters / 1000;
                    const mi = meters / 1609.344;
                    return meters < 1000
                      ? `${Math.round(meters)} m (${mi.toFixed(2)} mi)`
                      : `${km.toFixed(2)} km (${mi.toFixed(2)} mi)`;
                  })()}
                </span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {measurePoints.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setMeasurePoints((prev) => prev.slice(0, -1))}
                  className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Undo2 className="w-3 h-3" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={() => setMeasurePoints([])}
                  className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-semibold text-rose-600"
                >
                  Clear
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setMeasureMode(false)}
              className="rounded-lg bg-orange-500 px-2.5 py-1 font-semibold text-white"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Directions Drawer */}
      {showDirections && (
        <form
          onSubmit={handleComputeRoute}
          className="rounded-2xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/70 dark:bg-purple-950/25 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={originText}
              onChange={(e) => setOriginText(e.target.value)}
              placeholder="Origin (e.g. Kathmandu, or use My Location)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <input
              type="text"
              value={destinationText}
              onChange={(e) => setDestinationText(e.target.value)}
              placeholder="Destination (e.g. Pokhara)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'DRIVING', label: 'Drive', Icon: Car },
                  { id: 'WALKING', label: 'Walk', Icon: Footprints },
                  { id: 'BICYCLING', label: 'Bike', Icon: Bike },
                  { id: 'TRANSIT', label: 'Transit', Icon: Bus },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTravelMode(id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    travelMode === id
                      ? 'bg-purple-600 text-white'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {routeSummary && (
                <button
                  type="button"
                  onClick={() => {
                    clearRoutePolylines();
                    setRouteSummary(null);
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-2 py-1"
                >
                  Clear route
                </button>
              )}
              <button
                type="submit"
                disabled={routing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
              >
                {routing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
                Get Route
              </button>
            </div>
          </div>

          {routeError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{routeError}</p>
          )}
          {routeSummary && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 px-3.5 py-2.5 text-xs">
              <div className="text-slate-700 dark:text-slate-200 truncate">
                <span className="font-semibold">{routeSummary.startLabel}</span> →{' '}
                <span className="font-semibold">{routeSummary.endLabel}</span>
              </div>
              <div className="flex items-center gap-3 font-bold text-purple-600 dark:text-purple-400 shrink-0">
                <span>{routeSummary.distance}</span>
                <span>·</span>
                <span>{routeSummary.duration}</span>
              </div>
            </div>
          )}
        </form>
      )}

      {/* Nearby Places Categories */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
          <Compass className="w-3.5 h-3.5" />
          Nearby:
        </span>
        {NEARBY_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => handleSearchNearby(cat.id)}
            disabled={loadingNearby && nearbyCategory === cat.id}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors shrink-0 ${
              nearbyCategory === cat.id
                ? 'bg-gradient-to-r from-purple-600 to-orange-500 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-purple-100 dark:hover:bg-purple-900/40'
            }`}
          >
            {loadingNearby && nearbyCategory === cat.id ? 'Loading…' : cat.label}
          </button>
        ))}
      </div>

      {statusError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-200">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {statusError}
          </span>
          <button type="button" onClick={() => setStatusError(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Explicit-height Map Canvas */}
      <div className="w-full h-[460px] sm:h-[540px] rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-lg relative">
        <GoogleMap
          defaultCenter={DEFAULT_CENTER}
          defaultZoom={11}
          mapId="DEMO_MAP_ID"
          mapTypeId={mapType}
          gestureHandling="greedy"
          disableDefaultUI={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={(e) => {
            if (!measureMode || !e.detail?.latLng) return;
            const pt = e.detail.latLng;
            setMeasurePoints((prev) => [...prev, { lat: pt.lat, lng: pt.lng }]);
          }}
          className="w-full h-full"
        >
          {measurePoints.map((pt, idx) => (
            <AdvancedMarker
              key={`measure-${idx}-${pt.lat}-${pt.lng}`}
              position={pt}
              title={`Measure Point #${idx + 1}`}
            >
              <Pin background="#f97316" borderColor="#ffffff" glyphColor="#ffffff" scale={0.78} />
            </AdvancedMarker>
          ))}

          {selectedPlace && (
            <AdvancedMarker
              position={{ lat: selectedPlace.lat, lng: selectedPlace.lng }}
              title={selectedPlace.name}
              onClick={() => setActiveInfoId(selectedPlace.id)}
            >
              <Pin background="#9333ea" borderColor="#ffffff" glyphColor="#ffffff" />
            </AdvancedMarker>
          )}

          {userLocation && (
            <AdvancedMarker position={userLocation} title="Your Location">
              <Pin background="#0ea5e9" borderColor="#ffffff" glyphColor="#ffffff" scale={0.9} />
            </AdvancedMarker>
          )}

          {nearbyPlaces.map((place) => (
            <AdvancedMarker
              key={place.id}
              position={{ lat: place.lat, lng: place.lng }}
              title={place.name}
              onClick={() => setActiveInfoId(place.id)}
            >
              <Pin background="#f97316" borderColor="#ffffff" glyphColor="#ffffff" scale={0.85} />
            </AdvancedMarker>
          ))}

          {activePlace && (
            <InfoWindow
              position={{ lat: activePlace.lat, lng: activePlace.lng }}
              onCloseClick={() => setActiveInfoId(null)}
            >
              <div className="max-w-[240px] p-1 text-slate-900">
                <div className="font-bold text-sm leading-snug">{activePlace.name}</div>
                {activePlace.primaryType && (
                  <div className="text-[11px] font-medium text-purple-600 mt-0.5">
                    {activePlace.primaryType}
                  </div>
                )}
                {activePlace.address && (
                  <div className="text-xs text-slate-600 mt-1">{activePlace.address}</div>
                )}
                {typeof activePlace.rating === 'number' && (
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 mt-1">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    {activePlace.rating.toFixed(1)}
                    {activePlace.ratingCount ? ` (${activePlace.ratingCount})` : ''}
                  </div>
                )}
                <div className="mt-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setDestinationText(activePlace.name);
                      setShowDirections(true);
                    }}
                    className="text-xs font-bold text-purple-600 hover:underline"
                  >
                    Route to this place →
                  </button>
                </div>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>

      {/* Nearby Places Cards */}
      {nearbyPlaces.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {nearbyPlaces.slice(0, 6).map((place) => (
            <button
              key={place.id}
              type="button"
              onClick={() => {
                map?.panTo({ lat: place.lat, lng: place.lng });
                map?.setZoom(16);
                setActiveInfoId(place.id);
              }}
              className="flex flex-col items-start text-left rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 hover:border-purple-400 transition-colors"
            >
              <div className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                {place.name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                {place.address || place.primaryType || 'Nearby landmark'}
              </div>
              {typeof place.rating === 'number' && (
                <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 mt-1.5">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                  {place.rating.toFixed(1)}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function isValidMapsClientKey(key: string): boolean {
  if (!key) return false;
  const upper = key.toUpperCase();
  if (
    upper === 'MY_GOOGLE_MAPS_API_KEY' ||
    upper.startsWith('YOUR_') ||
    upper.includes('REPLACE_WITH')
  ) {
    return false;
  }
  return true;
}

export default function GoogleMapsModule({ focusCoords }: { focusCoords?: FocusCoords | null }) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
  const [mapsUnavailable, setMapsUnavailable] = useState(false);

  useEffect(() => {
    const onQuotaOrAuth = () => setMapsUnavailable(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaOrAuth);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaOrAuth);
  }, []);

  if (!isValidMapsClientKey(apiKey) || mapsUnavailable) {
    return (
      <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-100">
        <MapPin className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="min-w-0 leading-relaxed">
          <span className="font-semibold">Maps preview paused:</span>{' '}
          {mapsUnavailable
            ? 'Google Maps needs an active billing-enabled key right now.'
            : (
              <>
                add <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> in your environment settings to enable interactive maps.
              </>
            )}{' '}
          All other Global Explore tools continue working normally.
        </div>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} language="en" region="US">
      <InnerGoogleMapsExperience
        focusLat={focusCoords?.lat ?? null}
        focusLng={focusCoords?.lng ?? null}
        focusLabel={focusCoords?.label ?? ''}
      />
    </APIProvider>
  );
}
