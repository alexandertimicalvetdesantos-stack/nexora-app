import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudRain,
  Compass,
  Globe2,
  Info,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sun,
  Sunrise,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import type { FocusCoords } from './GoogleMapsModule';

interface EarthPreset {
  id: string;
  label: string;
  region: string;
  lat: number;
  lng: number;
  distance: number;
}

const EARTH_PRESETS: EarthPreset[] = [
  { id: 'kathmandu', label: 'Kathmandu, Nepal', region: 'Asia', lat: 27.7172, lng: 85.324, distance: 2.35 },
  { id: 'asia', label: 'Asia', region: 'Continent', lat: 34.0, lng: 98.0, distance: 3.1 },
  { id: 'europe', label: 'Europe', region: 'Continent', lat: 50.0, lng: 14.0, distance: 2.8 },
  { id: 'namerica', label: 'North America', region: 'Continent', lat: 40.0, lng: -98.0, distance: 3.1 },
  { id: 'samerica', label: 'South America', region: 'Continent', lat: -16.0, lng: -58.0, distance: 3.0 },
  { id: 'africa', label: 'Africa', region: 'Continent', lat: 4.0, lng: 20.0, distance: 3.0 },
  { id: 'oceania', label: 'Oceania', region: 'Continent', lat: -25.0, lng: 134.0, distance: 2.9 },
  { id: 'tokyo', label: 'Tokyo', region: 'Japan', lat: 35.6762, lng: 139.6503, distance: 2.3 },
  { id: 'newyork', label: 'New York', region: 'USA', lat: 40.7128, lng: -74.006, distance: 2.3 },
  { id: 'london', label: 'London', region: 'UK', lat: 51.5072, lng: -0.1276, distance: 2.3 },
  { id: 'dubai', label: 'Dubai', region: 'UAE', lat: 25.2048, lng: 55.2708, distance: 2.3 },
  { id: 'sydney', label: 'Sydney', region: 'Australia', lat: -33.8688, lng: 151.2093, distance: 2.35 },
];

// Major continent polygons [lon, lat] for crisp procedural day/night texture & coastline grid
const CONTINENT_POLYGONS: Array<{ color: string; pts: Array<[number, number]> }> = [
  {
    color: '#3f7d4d',
    pts: [
      [-168, 66], [-156, 71], [-136, 69], [-115, 68], [-94, 67], [-80, 62], [-64, 58],
      [-55, 50], [-65, 44], [-75, 36], [-81, 25], [-88, 21], [-83, 10], [-78, 8],
      [-85, 11], [-96, 16], [-105, 20], [-112, 28], [-117, 32], [-124, 42], [-132, 54],
      [-150, 60], [-164, 56],
    ],
  },
  {
    color: '#d9e5ee',
    pts: [[-52, 60], [-42, 62], [-22, 72], [-18, 81], [-45, 83], [-68, 77], [-58, 69]],
  },
  {
    color: '#337546',
    pts: [
      [-78, 9], [-72, 11], [-61, 10], [-50, 1], [-35, -6], [-39, -18], [-48, -26],
      [-56, -35], [-66, -46], [-69, -55], [-74, -50], [-72, -32], [-71, -18], [-81, -5],
    ],
  },
  {
    color: '#4c8353',
    pts: [
      [-9, 37], [3, 43], [14, 41], [24, 38], [30, 42], [42, 46], [56, 56], [60, 68],
      [38, 68], [26, 71], [12, 67], [5, 60], [8, 54], [-1, 49], [-5, 44],
    ],
  },
  {
    color: '#4c8353',
    pts: [[-6, 50], [2, 51], [1, 56], [-4, 58], [-8, 55]],
  },
  {
    color: '#9d8a55',
    pts: [
      [-17, 15], [-10, 35], [10, 37], [25, 32], [33, 31], [43, 12], [51, 11], [41, -3],
      [39, -15], [33, -26], [20, -35], [15, -24], [12, -8], [9, 4], [-5, 5], [-14, 10],
    ],
  },
  {
    color: '#4c8353',
    pts: [[44, -25], [47, -24], [50, -13], [47, -15]],
  },
  {
    color: '#5a824e',
    pts: [
      [27, 40], [36, 36], [42, 30], [50, 29], [59, 23], [52, 16], [44, 13], [36, 28],
      [60, 25], [68, 24], [77, 8], [86, 20], [92, 22], [100, 14], [104, 2], [109, 13],
      [114, 22], [122, 31], [126, 38], [134, 44], [142, 54], [162, 60], [176, 66],
      [152, 71], [116, 73], [84, 72], [60, 68], [52, 52], [40, 44],
    ],
  },
  {
    color: '#c2aa72',
    pts: [[35, 30], [49, 29], [59, 22], [52, 15], [44, 13], [38, 22]],
  },
  {
    color: '#c7ae73',
    pts: [[-16, 17], [-9, 31], [11, 33], [32, 30], [36, 19], [20, 14], [0, 14]],
  },
  {
    color: '#cbd6df',
    pts: [[75, 35], [84, 30], [92, 29], [97, 32], [89, 36], [80, 36]],
  },
  {
    color: '#4a7f4e',
    pts: [[130, 31], [136, 34], [141, 38], [145, 44], [140, 42], [135, 36]],
  },
  {
    color: '#347447',
    pts: [[96, 5], [105, -6], [116, -8], [118, -2], [109, 1], [102, 1]],
  },
  {
    color: '#b48752',
    pts: [
      [114, -22], [122, -16], [136, -12], [143, -11], [153, -27], [149, -37],
      [138, -36], [126, -33], [115, -34],
    ],
  },
  {
    color: '#4a7f4e',
    pts: [[167, -46], [174, -41], [178, -37], [173, -35], [170, -43]],
  },
  {
    color: '#e5eef5',
    pts: [[-180, -72], [-120, -74], [-60, -66], [0, -70], [60, -69], [120, -68], [180, -72], [180, -90], [-180, -90]],
  },
];

// Stylized major regional border chords [lon1, lat1, lon2, lat2] for geopolitical clarity
const BORDER_SEGMENTS: Array<[number, number, number, number]> = [
  [-125, 49, -95, 49], [-95, 49, -84, 46], [-79, 44, -67, 45], // US-Canada
  [-117, 32, -106, 31], [-106, 31, -97, 26], // US-Mexico
  [-74, 4, -70, -4], [-70, -4, -60, -14], [-60, -14, -55, -26], // Brazil-Andes
  [2, 43, -2, 43], [6, 46, 8, 49], [14, 47, 15, 54], [24, 45, 32, 52], // Europe
  [-6, 35, 10, 32], [10, 24, 25, 22], [25, 22, 34, 22], [32, 12, 42, 10], // North/East Africa
  [61, 25, 71, 34], [74, 34, 80, 30], [80, 30, 88, 27], [88, 27, 97, 28], // South Asia / Himalayas
  [88, 49, 118, 49], [118, 49, 134, 45], [73, 40, 85, 47], // Central/East Asia
  [129, -15, 129, -31], [138, -26, 138, -38], // Australia states hint
];

const NIGHT_CITIES: Array<[number, number, number]> = [
  [85.32, 27.72, 0.95], [77.21, 28.61, 1.0], [72.88, 19.08, 1.0], [88.36, 22.57, 0.9],
  [77.59, 12.97, 0.85], [80.27, 13.08, 0.85], [74.36, 31.55, 0.85], [67.0, 24.86, 0.85],
  [90.41, 23.81, 0.85], [79.86, 6.93, 0.65],
  [139.69, 35.69, 1.0], [135.5, 34.69, 0.9], [126.98, 37.57, 0.95], [116.4, 39.9, 1.0],
  [121.47, 31.23, 1.0], [114.17, 22.32, 0.95], [113.26, 23.13, 0.9], [104.07, 30.67, 0.8],
  [121.56, 25.03, 0.85], [100.5, 13.75, 0.9], [103.82, 1.35, 0.95], [106.85, -6.21, 0.9],
  [120.98, 14.6, 0.85], [106.66, 10.76, 0.8], [105.85, 21.03, 0.75],
  [-0.13, 51.51, 1.0], [2.35, 48.86, 1.0], [13.4, 52.52, 0.9], [4.9, 52.37, 0.9],
  [-3.7, 40.42, 0.9], [2.17, 41.39, 0.85], [12.5, 41.9, 0.9], [9.19, 45.46, 0.9],
  [16.37, 48.21, 0.8], [21.01, 52.23, 0.8], [37.62, 55.76, 0.95], [30.34, 59.93, 0.8],
  [28.98, 41.01, 0.95], [23.73, 37.98, 0.75], [18.07, 59.33, 0.75], [-9.14, 38.72, 0.75],
  [55.27, 25.2, 0.95], [46.68, 24.71, 0.85], [51.39, 35.69, 0.85], [31.24, 30.04, 0.95],
  [3.38, 6.52, 0.85], [28.05, -26.2, 0.85], [18.42, -33.92, 0.75], [36.82, -1.29, 0.75],
  [-7.59, 33.57, 0.75], [3.06, 36.75, 0.75], [38.74, 9.03, 0.7],
  [-74.01, 40.71, 1.0], [-87.63, 41.88, 0.95], [-118.24, 34.05, 1.0], [-122.42, 37.77, 0.9],
  [-122.33, 47.61, 0.85], [-95.37, 29.76, 0.9], [-96.8, 32.78, 0.9], [-80.19, 25.76, 0.9],
  [-79.38, 43.65, 0.9], [-73.57, 45.5, 0.85], [-99.13, 19.43, 0.95], [-84.39, 33.75, 0.85],
  [-71.06, 42.36, 0.9], [-77.04, 38.91, 0.9], [-104.99, 39.74, 0.8], [-112.07, 33.45, 0.85],
  [-46.63, -23.55, 0.95], [-43.17, -22.91, 0.9], [-58.38, -34.6, 0.95], [-70.67, -33.45, 0.85],
  [-77.04, -12.05, 0.8], [-74.07, 4.71, 0.85], [-66.9, 10.48, 0.75],
  [151.21, -33.87, 0.9], [144.96, -37.81, 0.85], [153.03, -27.47, 0.75], [115.86, -31.95, 0.7],
  [174.76, -36.85, 0.75],
];

function lonLatToXY(lon: number, lat: number, w: number, h: number): [number, number] {
  const x = ((lon + 180) / 360) * w;
  const y = ((90 - lat) / 180) * h;
  return [x, y];
}

function latLngToVec3(lat: number, lng: number, radius: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return out.set(x, y, z);
}

function vec3ToLatLng(v: THREE.Vector3): { lat: number; lng: number } {
  const r = v.length() || 1;
  const lat = Math.asin(THREE.MathUtils.clamp(v.y / r, -1, 1)) * (180 / Math.PI);
  const thetaDeg = Math.atan2(v.z, -v.x) * (180 / Math.PI);
  const lng = (((thetaDeg - 180) % 360) + 540) % 360 - 180;
  return { lat, lng };
}

function computeSubsolarDirection(
  utcHoursOverride: number | null,
  dateOverride: string | null,
  out = new THREE.Vector3()
): THREE.Vector3 {
  const now = new Date();
  let refDate = now;
  if (dateOverride && /^\d{4}-\d{2}-\d{2}$/.test(dateOverride)) {
    const parsed = new Date(`${dateOverride}T12:00:00Z`);
    if (Number.isFinite(parsed.getTime())) refDate = parsed;
  }
  const startOfYear = new Date(Date.UTC(refDate.getUTCFullYear(), 0, 1));
  const dayOfYear = Math.floor((refDate.getTime() - startOfYear.getTime()) / 86400000) + 1;
  const declination = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
  const utcHours =
    utcHoursOverride !== null
      ? utcHoursOverride
      : now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  const subsolarLon = (12 - utcHours) * 15;
  return latLngToVec3(declination, subsolarLon, 1, out).normalize();
}

function buildDayTexture(w = 1024, h = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#1e4268');
  grad.addColorStop(0.18, '#0c3663');
  grad.addColorStop(0.5, '#0a4a82');
  grad.addColorStop(0.82, '#0c3663');
  grad.addColorStop(1, '#1e4268');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  for (let lon = -150; lon <= 150; lon += 30) {
    const [x] = lonLatToXY(lon, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = lonLatToXY(0, lat, w, h);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  for (const poly of CONTINENT_POLYGONS) {
    ctx.beginPath();
    poly.pts.forEach(([lon, lat], i) => {
      const [x, y] = lonLatToXY(lon, lat, w, h);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.shadowColor = 'rgba(56, 189, 248, 0.35)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = poly.color;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function buildNightTexture(w = 1024, h = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#030816';
  ctx.fillRect(0, 0, w, h);

  for (const poly of CONTINENT_POLYGONS) {
    ctx.beginPath();
    poly.pts.forEach(([lon, lat], i) => {
      const [x, y] = lonLatToXY(lon, lat, w, h);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = '#0a1328';
    ctx.fill();
  }

  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (const [lon, lat, intensity] of NIGHT_CITIES) {
    const [cx, cy] = lonLatToXY(lon, lat, w, h);
    const radius = 5 + intensity * 11;
    const g = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, radius);
    g.addColorStop(0, `rgba(255, 244, 196, ${0.95 * intensity})`);
    g.addColorStop(0.35, `rgba(255, 196, 84, ${0.65 * intensity})`);
    g.addColorStop(1, 'rgba(255, 140, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 10; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 2 + rand() * radius * 0.9;
      ctx.fillStyle = `rgba(255, 214, 128, ${0.25 + rand() * 0.5})`;
      ctx.fillRect(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, 1.5, 1.5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function buildCloudTexture(w = 1024, h = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 240; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const rx = 18 + rand() * 56;
    const ry = 6 + rand() * 18;
    const alpha = 0.08 + rand() * 0.22;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rx);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function buildBordersGeometry(): THREE.BufferGeometry {
  const vertices: number[] = [];
  const R = 1.004;
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();

  // Coastlines from continent polygons
  for (const poly of CONTINENT_POLYGONS) {
    for (let i = 0; i < poly.pts.length; i++) {
      const [lon1, lat1] = poly.pts[i];
      const [lon2, lat2] = poly.pts[(i + 1) % poly.pts.length];
      latLngToVec3(lat1, lon1, R, vA);
      latLngToVec3(lat2, lon2, R, vB);
      vertices.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z);
    }
  }
  // Major regional borders
  for (const [lon1, lat1, lon2, lat2] of BORDER_SEGMENTS) {
    latLngToVec3(lat1, lon1, R, vA);
    latLngToVec3(lat2, lon2, R, vB);
    vertices.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z);
  }
  // Latitude parallels (-60, -30, 0 equator, 30, 60)
  for (const lat of [-60, -30, 0, 30, 60]) {
    for (let lon = -180; lon < 180; lon += 10) {
      latLngToVec3(lat, lon, R, vA);
      latLngToVec3(lat, lon + 10, R, vB);
      vertices.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  return geo;
}

interface QuickWeather {
  location: string;
  temp: number;
  condition: string;
  wind: number;
  humidity: number;
  cloudCover: number | null;
  precipMm: number;
  sunrise?: string;
  sunset?: string;
  updatedAt?: string;
}

interface GeocodeSuggestion {
  id: number;
  name: string;
  country: string;
  admin1: string;
  lat: number;
  lon: number;
}

interface IssState {
  lat: number;
  lon: number;
  altitudeKm: number | null;
  velocityKmh: number | null;
  source: string;
  updatedAt: string;
}

interface WeatherSector {
  id: string;
  label: string;
  lat: number;
  lon: number;
  tempC: number | null;
  windKmh: number | null;
  cloudCover: number | null;
  precipMm: number;
  condition: string;
}

interface AlertPin {
  id: string;
  title: string;
  kind: 'quake' | 'event';
  lat: number;
  lon: number;
  magnitude?: number;
}

export default function EarthViewModule({
  focusCoords,
  onOpenInMaps,
}: {
  focusCoords?: FocusCoords | null;
  onOpenInMaps?: (coords: FocusCoords) => void;
}) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const flyTargetRef = useRef<THREE.Vector3 | null>(null);
  const autoRotateRef = useRef(true);
  const rotationSpeedRef = useRef(1.0);
  const showCloudsRef = useRef(true);
  const showBordersRef = useRef(true);
  const showIssRef = useRef(true);
  const showWeatherLayerRef = useRef(false);
  const showAlertsLayerRef = useRef(false);
  const utcOverrideRef = useRef<number | null>(null);
  const dateOverrideRef = useRef<string | null>(null);
  const markerVecRef = useRef<THREE.Vector3 | null>(latLngToVec3(27.7172, 85.324, 1.018));
  const issVecRef = useRef<THREE.Vector3 | null>(null);
  const dynamicPinsRef = useRef<Array<{ lat: number; lon: number; color: string; size: number }>>([]);
  const pinsDirtyRef = useRef(false);

  const [autoRotate, setAutoRotate] = useState(true);
  const [rotationSpeed, setRotationSpeed] = useState(1.0);
  const [showClouds, setShowClouds] = useState(true);
  const [showBorders, setShowBorders] = useState(true);
  const [showIssLayer, setShowIssLayer] = useState(true);
  const [showWeatherLayer, setShowWeatherLayer] = useState(false);
  const [showAlertsLayer, setShowAlertsLayer] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [utcOverride, setUtcOverride] = useState<number | null>(null);
  const [dateOverride, setDateOverride] = useState<string>('');
  const [selectedPreset, setSelectedPreset] = useState<EarthPreset>(EARTH_PRESETS[0]);
  const [dockOpen, setDockOpen] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodeSuggestion[]>([]);
  const [searchingPlace, setSearchingPlace] = useState(false);

  const [quickWeather, setQuickWeather] = useState<QuickWeather | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [issData, setIssData] = useState<IssState | null>(null);
  const [weatherSectors, setWeatherSectors] = useState<WeatherSector[]>([]);
  const [radarUpdatedIso, setRadarUpdatedIso] = useState<string | null>(null);
  const [alertPins, setAlertPins] = useState<AlertPin[]>([]);
  const [nowUtcText, setNowUtcText] = useState(() => new Date().toUTCString());

  useEffect(() => { autoRotateRef.current = autoRotate; }, [autoRotate]);
  useEffect(() => { rotationSpeedRef.current = rotationSpeed; }, [rotationSpeed]);
  useEffect(() => { showCloudsRef.current = showClouds; }, [showClouds]);
  useEffect(() => { showBordersRef.current = showBorders; }, [showBorders]);
  useEffect(() => { showIssRef.current = showIssLayer; }, [showIssLayer]);
  useEffect(() => { showWeatherLayerRef.current = showWeatherLayer; }, [showWeatherLayer]);
  useEffect(() => { showAlertsLayerRef.current = showAlertsLayer; }, [showAlertsLayer]);
  useEffect(() => { utcOverrideRef.current = utcOverride; }, [utcOverride]);
  useEffect(() => { dateOverrideRef.current = dateOverride || null; }, [dateOverride]);

  useEffect(() => {
    const id = window.setInterval(() => setNowUtcText(new Date().toUTCString()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Track Fullscreen API state gracefully
  useEffect(() => {
    const onFsChange = () => {
      if (document.fullscreenElement === wrapperRef.current) {
        setIsFullscreen(true);
      } else if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        setIsFullscreen((v) => !v);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const fetchQuickWeather = useCallback(async (lat: number, lng: number, label: string) => {
    setLoadingWeather(true);
    try {
      const [wRes, sRes] = await Promise.allSettled([
        fetch(`/api/global/weather?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`),
        fetch(`/api/global/sun?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`),
      ]);
      const wData = wRes.status === 'fulfilled' ? await wRes.value.json() : null;
      const sData = sRes.status === 'fulfilled' ? await sRes.value.json() : null;
      if (wData?.ok && wData.current) {
        setQuickWeather({
          location: label,
          temp: Math.round(Number(wData.current.tempC ?? 0)),
          condition: wData.current.condition || 'Clear',
          wind: Math.round(Number(wData.current.windKmh ?? 0)),
          humidity: Math.round(Number(wData.current.humidity ?? 0)),
          cloudCover: typeof wData.current.cloudCover === 'number' ? Math.round(wData.current.cloudCover) : null,
          precipMm: Number(wData.current.precipitationMm ?? 0),
          sunrise: sData?.ok && sData.sunrise ? new Date(sData.sunrise).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined,
          sunset: sData?.ok && sData.sunset ? new Date(sData.sunset).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined,
          updatedAt: wData.updatedAt || new Date().toISOString(),
        });
      }
    } catch {
      // Keep globe view clean on transient failure
    } finally {
      setLoadingWeather(false);
    }
  }, []);

  const flyToLocation = useCallback((lat: number, lng: number, distance = 2.4, label?: string, autoFetchWeather = false) => {
    setAutoRotate(false);
    flyTargetRef.current = latLngToVec3(lat, lng, distance);
    markerVecRef.current = latLngToVec3(lat, lng, 1.018);
    if (label) {
      setSelectedPreset({ id: 'custom', label, region: `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`, lat, lng, distance });
      if (autoFetchWeather) {
        void fetchQuickWeather(lat, lng, label);
      }
    }
  }, [fetchQuickWeather]);

  // Ref for invoking globe click from WebGL pointerdown/up without re-creating scene
  const onGlobeTapRef = useRef<(lat: number, lng: number) => void>(() => {});
  onGlobeTapRef.current = (lat: number, lng: number) => {
    const label = `${lat >= 0 ? lat.toFixed(2) + '°N' : Math.abs(lat).toFixed(2) + '°S'}, ${lng >= 0 ? lng.toFixed(2) + '°E' : Math.abs(lng).toFixed(2) + '°W'}`;
    markerVecRef.current = latLngToVec3(lat, lng, 1.018);
    setSelectedPreset({ id: 'picked', label: `Pinned (${label})`, region: 'Globe Tap', lat, lng, distance: 2.35 });
    void fetchQuickWeather(lat, lng, `Pinned (${label})`);
  };

  useEffect(() => {
    if (focusCoords) {
      flyToLocation(focusCoords.lat, focusCoords.lng, 2.35, focusCoords.label || 'Selected Location', true);
    }
  }, [focusCoords, flyToLocation]);

  // Geocode Search inside NEXORA EARTH
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchingPlace(false);
      return;
    }
    setSearchingPlace(true);
    const id = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/global/geocode?q=${encodeURIComponent(q)}`);
        const data = await res.json();
        if (data?.ok && Array.isArray(data.results)) {
          setSearchResults(data.results);
        } else {
          setSearchResults([]);
        }
      } catch {
        setSearchResults([]);
      } finally {
        setSearchingPlace(false);
      }
    }, 300);
    return () => window.clearTimeout(id);
  }, [searchQuery]);

  // Poll live ISS position when ISS layer enabled
  useEffect(() => {
    if (!showIssLayer) {
      issVecRef.current = null;
      return;
    }
    let active = true;
    const loadIss = async () => {
      try {
        const res = await fetch('/api/global/iss');
        const data = await res.json();
        if (!active || !data?.ok || !data.iss) return;
        const { lat, lon, altitudeKm, velocityKmh, source } = data.iss;
        issVecRef.current = latLngToVec3(lat, lon, 1.07);
        setIssData({
          lat,
          lon,
          altitudeKm,
          velocityKmh,
          source: source || 'Live ISS Telemetry',
          updatedAt: data.updatedAt || new Date().toISOString(),
        });
      } catch {
        // Ignore background ISS transient error
      }
    };
    void loadIss();
    const id = window.setInterval(() => {
      void loadIss();
    }, 20000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [showIssLayer]);

  // Fetch Weather Radar Sectors when Weather layer toggled on
  useEffect(() => {
    if (!showWeatherLayer) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/global/weather/radar');
        const data = await res.json();
        if (!active || !data?.ok) return;
        setWeatherSectors(Array.isArray(data.sectors) ? data.sectors : []);
        setRadarUpdatedIso(data.latestRadarTimeIso || data.updatedAt || null);
      } catch {
        // Ignore transient radar fetch error
      }
    })();
    return () => { active = false; };
  }, [showWeatherLayer]);

  // Fetch USGS Quakes & NASA EONET alerts when Alerts layer toggled on
  useEffect(() => {
    if (!showAlertsLayer) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/global/alerts');
        const data = await res.json();
        if (!active || !data?.ok) return;
        const pins: AlertPin[] = [];
        for (const q of (data.earthquakes || []).slice(0, 18)) {
          if (typeof q.lat === 'number' && typeof q.lon === 'number') {
            pins.push({
              id: `q-${q.id}`,
              title: q.title || `M${q.magnitude} Earthquake`,
              kind: 'quake',
              lat: q.lat,
              lon: q.lon,
              magnitude: q.magnitude,
            });
          }
        }
        for (const ev of (data.naturalEvents || []).slice(0, 12)) {
          if (typeof ev.lat === 'number' && typeof ev.lon === 'number') {
            pins.push({
              id: `e-${ev.id}`,
              title: ev.title,
              kind: 'event',
              lat: ev.lat,
              lon: ev.lon,
            });
          }
        }
        setAlertPins(pins);
      } catch {
        // Ignore transient alert fetch error
      }
    })();
    return () => { active = false; };
  }, [showAlertsLayer]);

  // Sync dynamic overlay pin coordinates into ref for Three.js scene
  useEffect(() => {
    const next: Array<{ lat: number; lon: number; color: string; size: number }> = [];
    if (showWeatherLayer) {
      for (const s of weatherSectors) {
        next.push({
          lat: s.lat,
          lon: s.lon,
          color: s.precipMm > 0.2 ? '#38bdf8' : '#a855f7',
          size: 0.017,
        });
      }
    }
    if (showAlertsLayer) {
      for (const a of alertPins) {
        next.push({
          lat: a.lat,
          lon: a.lon,
          color: a.kind === 'quake' ? '#ef4444' : '#f59e0b',
          size: a.magnitude && a.magnitude >= 5.5 ? 0.021 : 0.015,
        });
      }
    }
    dynamicPinsRef.current = next;
    pinsDirtyRef.current = true;
  }, [showWeatherLayer, weatherSectors, showAlertsLayer, alertPins]);

  // WebGL Scene Initialization & Lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(rendererStr);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#020612');

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.copy(latLngToVec3(27.7172, 85.324, 2.75));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.45;
    controls.maxDistance = 5.4;
    controls.enablePan = false;

    const onControlStart = () => {
      flyTargetRef.current = null;
    };
    controls.addEventListener('start', onControlStart);

    // Textures & Earth Shader
    const dayTex = buildDayTexture(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 512 : 1024);
    const nightTex = buildNightTexture(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 512 : 1024);
    const cloudTex = buildCloudTexture(1024, 512);

    const earthUniforms = {
      uDayMap: { value: dayTex },
      uNightMap: { value: nightTex },
      uSunDir: { value: computeSubsolarDirection(utcOverrideRef.current, dateOverrideRef.current) },
    };

    const earthGeo = new THREE.SphereGeometry(1, isSoftwareGl ? 48 : 72, isSoftwareGl ? 32 : 48);
    const earthMat = new THREE.ShaderMaterial({
      uniforms: earthUniforms,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uDayMap;
        uniform sampler2D uNightMap;
        uniform vec3 uSunDir;
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 L = normalize(uSunDir);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float ndotl = dot(N, L);

          float dayFactor = smoothstep(-0.18, 0.22, ndotl);
          vec3 dayCol = texture2D(uDayMap, vUv).rgb * (0.28 + 0.85 * max(ndotl, 0.0));
          vec3 nightCol = texture2D(uNightMap, vUv).rgb * 1.4;

          float twilight = exp(-pow(ndotl * 6.5, 2.0));
          vec3 twilightTint = vec3(0.95, 0.38, 0.22) * twilight * 0.28;

          float isOcean = step(dayCol.g, dayCol.b + 0.04);
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 28.0) * isOcean * max(ndotl, 0.0) * 0.22;

          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
          vec3 rimCol = mix(vec3(0.18, 0.38, 0.78), vec3(0.42, 0.74, 1.0), dayFactor) * fresnel * 0.42;

          vec3 col = mix(nightCol, dayCol, dayFactor) + twilightTint + vec3(spec) + rimCol;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    scene.add(earthMesh);

    // Borders + Coastline Graticule
    const bordersGeo = buildBordersGeometry();
    const bordersMat = new THREE.LineBasicMaterial({ color: '#93c5fd', transparent: true, opacity: 0.28 });
    const bordersMesh = new THREE.LineSegments(bordersGeo, bordersMat);
    scene.add(bordersMesh);

    // Clouds Layer
    const cloudGeo = new THREE.SphereGeometry(1.013, 48, 32);
    const cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    scene.add(cloudMesh);

    // Atmosphere Outer Shell
    const atmoGeo = new THREE.SphereGeometry(1.08, 48, 32);
    const atmoMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float rim = pow(clamp(0.65 - dot(vNormal, vViewDir), 0.0, 1.0), 3.0);
          gl_FragColor = vec4(0.32, 0.62, 1.0, rim * 0.55);
        }
      `,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    scene.add(atmoMesh);

    // Selected Location Pin
    const pinGeo = new THREE.SphereGeometry(0.022, 16, 16);
    const pinMat = new THREE.MeshBasicMaterial({ color: '#f97316' });
    const pinMesh = new THREE.Mesh(pinGeo, pinMat);
    if (markerVecRef.current) pinMesh.position.copy(markerVecRef.current);
    scene.add(pinMesh);

    // ISS Orbital Craft Group + Equatorial/Inclined Track Ring
    const issGroup = new THREE.Group();
    const issCoreGeo = new THREE.BoxGeometry(0.028, 0.012, 0.012);
    const issCoreMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const issSolarGeo = new THREE.BoxGeometry(0.01, 0.004, 0.056);
    const issSolarMat = new THREE.MeshBasicMaterial({ color: '#a855f7' });
    const issCore = new THREE.Mesh(issCoreGeo, issCoreMat);
    const issSolarL = new THREE.Mesh(issSolarGeo, issSolarMat);
    issSolarL.position.x = 0.018;
    const issSolarR = new THREE.Mesh(issSolarGeo, issSolarMat);
    issSolarR.position.x = -0.018;
    issGroup.add(issCore, issSolarL, issSolarR);
    issGroup.visible = false;
    scene.add(issGroup);

    const orbitRingGeo = new THREE.RingGeometry(1.068, 1.072, 96);
    const orbitRingMat = new THREE.MeshBasicMaterial({
      color: '#c084fc',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35,
    });
    const orbitRing = new THREE.Mesh(orbitRingGeo, orbitRingMat);
    orbitRing.rotation.x = Math.PI / 2 - (51.6 * Math.PI) / 180;
    scene.add(orbitRing);

    // Dynamic Weather / Alerts Markers Container
    const overlayGroup = new THREE.Group();
    scene.add(overlayGroup);
    const overlayPinGeo = new THREE.SphereGeometry(1, 10, 10);
    const overlayMaterials = new Map<string, THREE.MeshBasicMaterial>();

    const rebuildOverlayPins = () => {
      while (overlayGroup.children.length > 0) {
        overlayGroup.remove(overlayGroup.children[0]);
      }
      for (const item of dynamicPinsRef.current) {
        let mat = overlayMaterials.get(item.color);
        if (!mat) {
          mat = new THREE.MeshBasicMaterial({ color: item.color });
          overlayMaterials.set(item.color, mat);
        }
        const m = new THREE.Mesh(overlayPinGeo, mat);
        m.scale.setScalar(item.size);
        latLngToVec3(item.lat, item.lon, 1.016, m.position);
        overlayGroup.add(m);
      }
      pinsDirtyRef.current = false;
    };

    // Starfield
    const starCount = 1500;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 18 + Math.random() * 24;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: '#cbd5f5', size: 0.08, transparent: true, opacity: 0.78 });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Pre-allocated raycasting objects for tap-on-globe (never allocated inside tick)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const sunDirScratch = new THREE.Vector3();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(earthMesh, false);
      if (hits.length > 0) {
        const { lat, lng } = vec3ToLatLng(hits[0].point);
        onGlobeTapRef.current(lat, lng);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Also trigger resize when fullscreen CSS state toggles
    const resizeObs = new ResizeObserver(() => onResize());
    resizeObs.observe(container);

    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const afterDraw = (fn: () => void) => {
      if (isSoftwareGl) {
        rafId = window.requestAnimationFrame(() => {
          rafId = window.requestAnimationFrame(fn);
        });
      } else {
        rafId = window.requestAnimationFrame(fn);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      computeSubsolarDirection(utcOverrideRef.current, dateOverrideRef.current, sunDirScratch);
      earthUniforms.uSunDir.value.copy(sunDirScratch);

      bordersMesh.visible = showBordersRef.current;
      cloudMesh.visible = showCloudsRef.current;
      if (showCloudsRef.current) {
        cloudMesh.rotation.y += dt * 0.015 * rotationSpeedRef.current;
      }

      if (showIssRef.current && issVecRef.current) {
        issGroup.visible = true;
        issGroup.position.copy(issVecRef.current);
        issGroup.lookAt(0, 0, 0);
        orbitRing.visible = true;
      } else {
        issGroup.visible = false;
        orbitRing.visible = showIssRef.current;
      }

      if (pinsDirtyRef.current) {
        rebuildOverlayPins();
      }
      overlayGroup.visible = showWeatherLayerRef.current || showAlertsLayerRef.current;

      if (markerVecRef.current) {
        pinMesh.position.copy(markerVecRef.current);
      }

      if (flyTargetRef.current) {
        const alpha = 1 - Math.exp(-5.0 * dt);
        camera.position.lerp(flyTargetRef.current, alpha);
        if (camera.position.distanceTo(flyTargetRef.current) < 0.02) {
          flyTargetRef.current = null;
        }
      } else if (autoRotateRef.current) {
        const angle = dt * 0.14 * rotationSpeedRef.current;
        const x = camera.position.x;
        const z = camera.position.z;
        camera.position.x = x * Math.cos(angle) - z * Math.sin(angle);
        camera.position.z = x * Math.sin(angle) + z * Math.cos(angle);
      }

      controls.update();
      renderer.render(scene, camera);
      afterDraw(tick);
    };

    afterDraw(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      bordersGeo.dispose();
      bordersMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      pinGeo.dispose();
      pinMat.dispose();
      issCoreGeo.dispose();
      issCoreMat.dispose();
      issSolarGeo.dispose();
      issSolarMat.dispose();
      orbitRingGeo.dispose();
      orbitRingMat.dispose();
      overlayPinGeo.dispose();
      overlayMaterials.forEach((m) => m.dispose());
      starGeo.dispose();
      starMat.dispose();
      dayTex.dispose();
      nightTex.dispose();
      cloudTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  const currentUtcHourLabel =
    utcOverride !== null
      ? `${String(Math.floor(utcOverride)).padStart(2, '0')}:${String(Math.round((utcOverride % 1) * 60)).padStart(2, '0')} UTC`
      : 'Live UTC';

  return (
    <div className="space-y-4">
      {/* Globe Container — zero backdrop-blur over WebGL canvas */}
      <div
        ref={wrapperRef}
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 w-screen h-screen bg-[#020612]'
            : 'relative w-full h-[500px] sm:h-[580px] rounded-3xl overflow-hidden border border-slate-800 bg-[#020612] shadow-2xl'
        }
      >
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing touch-none" />

        {/* Minimal Top Header Bar (solid dark bg, zero backdrop-blur) */}
        <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          {/* Active Coordinate & Quick Actions */}
          <div className="flex items-center gap-2 rounded-2xl bg-slate-950 border border-slate-800 px-3 py-2 text-white pointer-events-auto max-w-full">
            <Globe2 className="w-4 h-4 text-purple-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold truncate max-w-[160px] sm:max-w-[220px]">{selectedPreset.label}</div>
              <div className="text-[10px] text-slate-400 truncate">
                {selectedPreset.lat.toFixed(2)}°, {selectedPreset.lng.toFixed(2)}° · {currentUtcHourLabel}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void fetchQuickWeather(selectedPreset.lat, selectedPreset.lng, selectedPreset.label)}
              disabled={loadingWeather}
              className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-[10px] font-semibold text-sky-300 shrink-0 min-h-[32px]"
            >
              {loadingWeather ? '…' : 'Weather'}
            </button>
            {onOpenInMaps && (
              <button
                type="button"
                onClick={() =>
                  onOpenInMaps({
                    lat: selectedPreset.lat,
                    lng: selectedPreset.lng,
                    label: selectedPreset.label,
                  })
                }
                className="rounded-lg bg-purple-600 hover:bg-purple-500 px-2.5 py-1.5 text-[10px] font-semibold text-white shrink-0 min-h-[32px]"
              >
                Open Map
              </button>
            )}
          </div>

          {/* Search City / Country + Fullscreen */}
          <div className="flex items-center gap-2 pointer-events-auto relative">
            <div className="flex items-center gap-1.5 rounded-2xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-white w-48 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Fly to city or country..."
                className="w-full bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none min-h-[28px]"
              />
              {searchingPlace && <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-400 shrink-0" />}
              {searchQuery && !searchingPlace && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                  className="text-slate-400 hover:text-white"
                  aria-label="Clear globe search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="rounded-2xl bg-slate-950 border border-slate-800 p-2.5 text-slate-200 hover:text-white hover:border-purple-500 min-h-[40px] min-w-[40px] flex items-center justify-center"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Explore'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Explore'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {searchResults.length > 0 && (
              <div className="absolute top-12 left-0 w-64 sm:w-72 rounded-2xl bg-slate-950 border border-slate-700 shadow-2xl overflow-hidden z-30">
                {searchResults.slice(0, 6).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      const lbl = [r.name, r.country].filter(Boolean).join(', ');
                      setSearchQuery(r.name);
                      setSearchResults([]);
                      flyToLocation(r.lat, r.lon, 2.2, lbl, true);
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-800 border-b last:border-b-0 border-slate-800 text-xs"
                  >
                    <div className="font-bold text-white truncate">{r.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {[r.admin1, r.country].filter(Boolean).join(' · ')}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Optional Live Weather + Sun Telemetry Card */}
        {quickWeather && (
          <div className="absolute top-16 left-3 rounded-2xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-white text-xs space-y-1.5 max-w-[270px]">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-orange-300 truncate">{quickWeather.location}</div>
              <button
                type="button"
                onClick={() => setQuickWeather(null)}
                className="text-slate-500 hover:text-white"
                aria-label="Close weather card"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-200">
              <span className="inline-flex items-center gap-1">
                <Thermometer className="w-3 h-3 text-pink-400" />
                {quickWeather.temp}°C
              </span>
              <span className="inline-flex items-center gap-1">
                <CloudRain className="w-3 h-3 text-sky-400" />
                {quickWeather.humidity}%
              </span>
              <span className="inline-flex items-center gap-1">
                <Wind className="w-3 h-3 text-emerald-400" />
                {quickWeather.wind} km/h
              </span>
              {quickWeather.cloudCover !== null && (
                <span className="inline-flex items-center gap-1">
                  <Cloud className="w-3 h-3 text-slate-300" />
                  {quickWeather.cloudCover}%
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-400">{quickWeather.condition}</div>
            {(quickWeather.sunrise || quickWeather.sunset) && (
              <div className="flex items-center gap-2 text-[10px] text-amber-300 pt-0.5 border-t border-slate-800">
                <Sunrise className="w-3 h-3 shrink-0" />
                <span>
                  Sun: {quickWeather.sunrise || '—'} / {quickWeather.sunset || '—'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Optional ISS Orbital Live Chip */}
        {showIssLayer && issData && !quickWeather && (
          <button
            type="button"
            onClick={() => flyToLocation(issData.lat, issData.lon, 2.55, 'ISS (ZARYA) Orbit', false)}
            className="hidden sm:flex absolute top-16 left-3 items-center gap-2 rounded-2xl bg-slate-950 border border-purple-800/80 px-3 py-1.5 text-[11px] text-white hover:border-purple-500"
          >
            <Orbit className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <span className="font-semibold text-purple-200">ISS:</span>
            <span className="tabular-nums text-slate-300">
              {issData.lat.toFixed(1)}°, {issData.lon.toFixed(1)}°
            </span>
            {issData.velocityKmh !== null && (
              <span className="text-orange-300 font-semibold">{issData.velocityKmh.toLocaleString()} km/h</span>
            )}
          </button>
        )}

        {/* Collapsible Bottom Command Dock */}
        <div className="absolute bottom-3 left-3 right-3 rounded-2xl bg-slate-950 border border-slate-800 text-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-[11px] font-semibold min-h-[34px]"
              >
                {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                {autoRotate ? 'Pause' : 'Rotate'}
              </button>
              <button
                type="button"
                onClick={() => setShowClouds((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold min-h-[34px] ${
                  showClouds ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                <Cloud className="w-3 h-3" />
                Clouds
              </button>
              <button
                type="button"
                onClick={() => setShowBorders((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold min-h-[34px] ${
                  showBorders ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                <Compass className="w-3 h-3" />
                Borders
              </button>
              <button
                type="button"
                onClick={() => setShowIssLayer((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold min-h-[34px] ${
                  showIssLayer ? 'bg-purple-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                <Orbit className="w-3 h-3" />
                ISS
              </button>
              <button
                type="button"
                onClick={() => setShowWeatherLayer((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold min-h-[34px] ${
                  showWeatherLayer ? 'bg-pink-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                <CloudRain className="w-3 h-3" />
                Radar
              </button>
              <button
                type="button"
                onClick={() => setShowAlertsLayer((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold min-h-[34px] ${
                  showAlertsLayer ? 'bg-orange-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                Alerts
              </button>
              <button
                type="button"
                onClick={() => {
                  setUtcOverride(null);
                  setDateOverride('');
                  setRotationSpeed(1.0);
                  setAutoRotate(true);
                  setSelectedPreset(EARTH_PRESETS[0]);
                  markerVecRef.current = latLngToVec3(27.7172, 85.324, 1.018);
                  flyTargetRef.current = latLngToVec3(27.7172, 85.324, 2.75);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 min-h-[34px]"
                title="Reset 3D Earth view"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white px-2 py-1"
            >
              <Layers className="w-3.5 h-3.5 text-purple-400" />
              Dock
              {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          </div>

          {dockOpen && (
            <div className="px-3.5 pb-3 pt-2 border-t border-slate-800 space-y-2.5">
              {/* Day / Night UTC Solar Terminator Scrubber + Date + Speed */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center text-[11px]">
                <div className="md:col-span-6 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-amber-300 font-semibold shrink-0">
                    <Sun className="w-3.5 h-3.5" />
                    UTC:
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={0.25}
                    value={utcOverride ?? new Date().getUTCHours() + new Date().getUTCMinutes() / 60}
                    onChange={(e) => setUtcOverride(Number(e.target.value))}
                    className="flex-1 accent-purple-500"
                    aria-label="UTC hour for day and night solar terminator"
                  />
                  {(utcOverride !== null || dateOverride) && (
                    <button
                      type="button"
                      onClick={() => {
                        setUtcOverride(null);
                        setDateOverride('');
                      }}
                      className="text-[10px] font-semibold text-purple-300 hover:underline shrink-0"
                    >
                      Live UTC
                    </button>
                  )}
                </div>

                <div className="md:col-span-3 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-pink-400 shrink-0" />
                  <input
                    type="date"
                    value={dateOverride || new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setDateOverride(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[10px] text-white w-full"
                    aria-label="Astronomical date for solar declination"
                  />
                </div>

                <div className="md:col-span-3 flex items-center gap-2">
                  <span className="text-slate-400 shrink-0">Speed: {rotationSpeed.toFixed(1)}x</span>
                  <input
                    type="range"
                    min={0.2}
                    max={2.5}
                    step={0.1}
                    value={rotationSpeed}
                    onChange={(e) => setRotationSpeed(Number(e.target.value))}
                    className="flex-1 accent-orange-500"
                    aria-label="Globe spin speed"
                  />
                </div>
              </div>

              {/* Continents & Major Cities Quick-Fly */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {EARTH_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(preset);
                      flyToLocation(preset.lat, preset.lng, preset.distance);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold shrink-0 transition-colors ${
                      selectedPreset.id === preset.id
                        ? 'bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Active Layer Live Summary Strip */}
      {(showWeatherLayer || showAlertsLayer) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {showWeatherLayer && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                <span className="inline-flex items-center gap-1.5">
                  <CloudRain className="w-4 h-4 text-pink-500" />
                  Global Radar & Atmospheric Matrix
                </span>
                <span className="text-[10px] font-normal text-slate-500">
                  {radarUpdatedIso ? `RainViewer ${new Date(radarUpdatedIso).toLocaleTimeString()}` : 'Open-Meteo Live'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {weatherSectors.slice(0, 6).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => flyToLocation(s.lat, s.lon, 2.25, s.label, true)}
                    className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-left hover:border-purple-400"
                  >
                    <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">{s.label}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {s.tempC !== null ? `${s.tempC}°C` : '—'} · {s.windKmh ?? '—'} km/h
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {showAlertsLayer && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-orange-500" />
                  Earthquakes (USGS) & Natural Events (NASA)
                </span>
                <span className="text-[10px] font-normal text-slate-500">{alertPins.length} plotted</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {alertPins.slice(0, 6).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => flyToLocation(a.lat, a.lon, 2.2, a.title, false)}
                    className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-left hover:border-orange-400"
                  >
                    <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">{a.title}</div>
                    <div className="text-[10px] text-slate-500">
                      {a.kind === 'quake' ? 'USGS Seismic' : 'NASA EONET'} · {a.lat.toFixed(1)}°, {a.lon.toFixed(1)}°
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Honest Imagery & Timing Disclosure */}
      <div className="flex items-start gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-2.5 text-[11px] text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-slate-800 dark:text-slate-200">Imagery & Timing Notice:</span>{' '}
          Tap anywhere on the globe to inspect coordinates, weather, and sunrise/sunset. This 3D Earth view renders
          procedural landmass, city-light, border, and cloud layers paired with real-time UTC astronomical solar lighting
          (updated <span className="font-mono">{nowUtcText}</span>). Live telemetry overlays cite their upstream APIs (ISS,
          RainViewer, Open-Meteo, USGS, NASA EONET) and timestamps explicitly. Use <span className="font-semibold">Open Map</span>{' '}
          for Google Maps satellite imagery.
        </div>
      </div>
    </div>
  );
}
