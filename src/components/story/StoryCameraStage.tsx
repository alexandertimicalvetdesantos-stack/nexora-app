import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Zap,
  ZapOff,
  Settings,
  RefreshCw,
  Image as ImageIcon,
  Timer,
  Grid3x3,
  Type,
  Camera,
  Video,
  Repeat,
  Hand,
  Layers,
  LayoutGrid,
  Sparkles,
  Gauge,
  FastForward,
  SplitSquareHorizontal,
  Search,
  Check,
  CheckCheck,
  Music2,
  FolderOpen,
  Wand2,
  Archive,
  FileText,
  Radio,
  AlertCircle,
  ChevronRight,
  ChevronDown,
  Plus,
  Trash2,
  Calendar,
  ShieldAlert,
} from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useNexora } from '../../context/NexoraContext';
import {
  COLLAGE_LAYOUTS,
  STORY_EFFECTS,
  STORY_FILTERS,
  composeCollageFile,
  formatBytes,
  formatTimer,
  getFilterCss,
  makeId,
  type BottomCaptureTab,
  type CameraModeId,
  type LocalMediaItem,
  type StorySettingsPayload,
} from '../../lib/storyMedia';
import { StoryEffectOverlay } from './StoryEffectOverlay';

const CAMERA_MODES: Array<{
  id: CameraModeId;
  label: string;
  short: string;
  icon: typeof Camera;
  experimental?: boolean;
  hint: string;
}> = [
  { id: 'create', label: 'Create', short: 'Aa', icon: Type, hint: 'Start with styled typography, templates & stickers' },
  { id: 'photo', label: 'Photo', short: 'Photo', icon: Camera, hint: 'Tap shutter for a crisp 9:16 photo' },
  { id: 'video', label: 'Video', short: 'Video', icon: Video, hint: 'Tap to start / stop video recording' },
  { id: 'boomerang', label: 'Boomerang', short: 'Boom', icon: Repeat, hint: 'Captures a short 2.2s looping clip' },
  { id: 'hands_free', label: 'Hands-Free', short: 'Hands', icon: Hand, hint: 'Tap once — auto-records up to 15s hands-free' },
  { id: 'multi_capture', label: 'Multi-Capture', short: 'Multi', icon: Layers, hint: 'Capture multiple photos into one carousel story' },
  { id: 'layout', label: 'Layout', short: 'Layout', icon: LayoutGrid, hint: 'Capture or place photos into a grid collage' },
  { id: 'green_screen', label: 'Green Screen', short: 'Green', icon: Sparkles, experimental: true, hint: 'Client-side chroma-key backdrop preview' },
  { id: 'slow_motion', label: 'Slow Motion', short: '0.5×', icon: Gauge, hint: 'Records video preset to 0.5× slow playback' },
  { id: 'time_lapse', label: 'Time Lapse', short: '2×', icon: FastForward, hint: 'Records video preset to 2× fast playback' },
  { id: 'dual_camera', label: 'Dual Camera', short: 'Dual', icon: SplitSquareHorizontal, experimental: true, hint: 'Front + back requires multi-cam hardware support' },
];

export interface CameraCapturePayload {
  kind: 'text' | 'photo' | 'video';
  captureMode: CameraModeId;
  primaryFile?: File;
  primaryUrl?: string;
  extraItems?: LocalMediaItem[];
  filterId: string;
  effectId: string;
  openTool?: 'templates' | 'music' | 'collage' | 'ai' | 'text' | 'effects';
  videoSpeed?: number;
  boomerangLoop?: boolean;
}

interface StoryCameraStageProps {
  initialScreen: 'camera' | 'gallery';
  cloudGallery: LocalMediaItem[];
  settings: StorySettingsPayload;
  onUpdateSettings: (patch: Partial<StorySettingsPayload>) => void;
  onClose: () => void;
  onProceedToEditor: (payload: CameraCapturePayload) => void;
  onOpenVault: (tab: 'drafts' | 'archive' | 'highlights' | 'privacy') => void;
  onSwitchMainDestination?: (tab: BottomCaptureTab) => void;
}

export function StoryCameraStage({
  initialScreen,
  cloudGallery,
  settings,
  onUpdateSettings,
  onClose,
  onProceedToEditor,
  onOpenVault,
  onSwitchMainDestination,
}: StoryCameraStageProps) {
  const { user, showToast } = useNexora();
  const [screen, setScreen] = useState<'camera' | 'gallery'>(initialScreen);
  const [bottomTab, setBottomTab] = useState<BottomCaptureTab>('STORY');

  // Camera state
  const [mode, setMode] = useState<CameraModeId>('photo');
  const [showAllModes, setShowAllModes] = useState(false);
  const [facing, setFacing] = useState<'user' | 'environment'>('environment');
  const [flashMode, setFlashMode] = useState<'off' | 'on' | 'auto'>('off');
  const [screenFlashActive, setScreenFlashActive] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; native: boolean }>({
    min: 1,
    max: 4,
    native: false,
  });
  const [countdownSec, setCountdownSec] = useState<0 | 3 | 10>(0);
  const [countdownLeft, setCountdownLeft] = useState<number | null>(null);
  const [showGrid, setShowGrid] = useState(false);
  const [mirrorFront, setMirrorFront] = useState(true);
  const [hdPreset, setHdPreset] = useState<'720p' | '1080p'>('1080p');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeFilterId, setActiveFilterId] = useState('none');
  const [activeEffectId, setActiveEffectId] = useState('none');
  const [recentEffects, setRecentEffects] = useState<string[]>(['none', 'aurora', 'lightleak', 'vhs', 'sparkles']);

  // Permission & hardware
  const [camStatus, setCamStatus] = useState<'idle' | 'requesting' | 'ready' | 'denied' | 'unavailable'>('idle');
  const [camError, setCamError] = useState('');
  const [videoDeviceCount, setVideoDeviceCount] = useState(0);
  const [torchSupported, setTorchSupported] = useState(false);

  // Recording & multi-capture & layout
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [multiCaptures, setMultiCaptures] = useState<LocalMediaItem[]>([]);
  const [layoutId, setLayoutId] = useState<'2v' | '2h' | '3t' | '4g' | '6g'>('2v');
  const [layoutShots, setLayoutShots] = useState<string[]>([]);
  const [buildingCollage, setBuildingCollage] = useState(false);

  // LIVE honest modal state
  const [liveTitle, setLiveTitle] = useState('');
  const [schedulingLive, setSchedulingLive] = useState(false);

  // Gallery state
  const [localMedia, setLocalMedia] = useState<LocalMediaItem[]>([]);
  const [album, setAlbum] = useState<'Recents' | 'Photos' | 'Videos' | 'Camera' | 'Collage' | 'Cloud'>('Recents');
  const [searchQuery, setSearchQuery] = useState('');
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewItem, setPreviewItem] = useState<LocalMediaItem | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCamInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (autoStopTimerRef.current) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsRecording(false);
    setRecordSeconds(0);
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamStatus('unavailable');
      setCamError('Camera API is not available in this browser context. Use Gallery or Upload instead.');
      return;
    }
    stopCamera();
    setCamStatus('requesting');
    setCamError('');
    try {
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      const cams = devices.filter((d) => d.kind === 'videoinput');
      setVideoDeviceCount(cams.length);

      const needAudio = ['video', 'hands_free', 'slow_motion', 'time_lapse'].includes(mode) || bottomTab === 'LIVE';
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: facing },
          width: { ideal: hdPreset === '1080p' ? 1080 : 720 },
          height: { ideal: hdPreset === '1080p' ? 1920 : 1280 },
        },
        audio: needAudio,
      };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch {
        // Fallback without audio or facing constraint for desktop/Android devices
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      const vTrack = stream.getVideoTracks()[0];
      const caps = (vTrack?.getCapabilities?.() || {}) as Record<string, unknown>;
      setTorchSupported(Boolean(caps.torch));
      if (caps.zoom && typeof caps.zoom === 'object') {
        const z = caps.zoom as { min?: number; max?: number };
        setZoomRange({ min: z.min ?? 1, max: Math.min(8, z.max ?? 4), native: true });
      } else {
        setZoomRange({ min: 1, max: 4, native: false });
      }
      setCamStatus('ready');
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCamStatus('denied');
        setCamError('Camera permission was denied. Allow camera access in browser/Android settings or select from Gallery.');
      } else {
        setCamStatus('unavailable');
        setCamError(err instanceof Error ? err.message : 'No camera detected. You can still upload from Gallery.');
      }
    }
  }, [facing, hdPreset, mode, bottomTab, stopCamera]);

  useEffect(() => {
    if (screen === 'camera' && mode !== 'create') {
      void startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [screen, mode, facing, hdPreset, startCamera, stopCamera]);

  // Apply native zoom / torch when supported
  useEffect(() => {
    const vTrack = streamRef.current?.getVideoTracks()[0];
    if (!vTrack?.applyConstraints) return;
    const advanced: Record<string, unknown>[] = [];
    if (zoomRange.native) advanced.push({ zoom });
    if (torchSupported) advanced.push({ torch: flashMode === 'on' });
    if (advanced.length > 0) {
      vTrack.applyConstraints({ advanced } as MediaTrackConstraints).catch(() => {});
    }
  }, [zoom, flashMode, zoomRange.native, torchSupported]);

  const registerEffect = (effectId: string) => {
    setActiveEffectId(effectId);
    setRecentEffects((prev) => [effectId, ...prev.filter((id) => id !== effectId)].slice(0, 8));
  };

  const capturePhotoFrame = useCallback(async (): Promise<File | null> => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) {
      showToast('Camera is not ready yet. Pick a photo from Gallery or retry camera.', 'info');
      return null;
    }
    if (flashMode === 'on' && facing === 'user') {
      setScreenFlashActive(true);
      await new Promise((r) => setTimeout(r, 150));
    }
    const vw = video.videoWidth || 1080;
    const vh = video.videoHeight || 1920;
    const canvas = document.createElement('canvas');
    canvas.width = vw;
    canvas.height = vh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.save();
    if (facing === 'user' && mirrorFront) {
      ctx.translate(vw, 0);
      ctx.scale(-1, 1);
    }
    const filterCss = getFilterCss(activeFilterId);
    if (filterCss !== 'none') ctx.filter = filterCss;

    // Digital zoom crop if native zoom unavailable
    if (!zoomRange.native && zoom > 1) {
      const cw = vw / zoom;
      const ch = vh / zoom;
      ctx.drawImage(video, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, vw, vh);
    } else {
      ctx.drawImage(video, 0, 0, vw, vh);
    }
    ctx.restore();
    setScreenFlashActive(false);

    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) return null;
    return new File([blob], `nexora_story_${Date.now()}.jpg`, { type: 'image/jpeg' });
  }, [activeFilterId, facing, flashMode, mirrorFront, showToast, zoom, zoomRange.native]);

  const stopRecording = useCallback(() => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (autoStopTimerRef.current) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  const startRecording = useCallback(
    (maxSeconds: number, captureModeOverride?: CameraModeId) => {
      const stream = streamRef.current;
      if (!stream) {
        showToast('Start the camera first or choose a video from Gallery.', 'info');
        return;
      }
      if (typeof MediaRecorder === 'undefined') {
        showToast('Video recording is unsupported in this browser. Upload a video from Gallery.', 'error');
        return;
      }
      const m = captureModeOverride || mode;
      const preferredTypes = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      chunksRef.current = [];
      try {
        const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        rec.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'video/webm' });
          if (blob.size === 0) return;
          const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
          const file = new File([blob], `nexora_${m}_${Date.now()}.${ext}`, { type: blob.type });
          const url = URL.createObjectURL(file);
          const item: LocalMediaItem = {
            id: makeId('cam'),
            name: file.name,
            kind: 'video',
            url,
            file,
            mimeType: file.type,
            sizeBytes: file.size,
            durationSec: Math.max(1, recordSeconds),
            album: 'Camera',
            createdAtMs: Date.now(),
          };
          setLocalMedia((prev) => [item, ...prev]);
          onProceedToEditor({
            kind: 'video',
            captureMode: m,
            primaryFile: file,
            primaryUrl: url,
            filterId: activeFilterId,
            effectId: activeEffectId,
            videoSpeed: m === 'slow_motion' ? 0.5 : m === 'time_lapse' ? 2 : 1,
            boomerangLoop: m === 'boomerang',
          });
        };
        recorderRef.current = rec;
        rec.start(250);
        setIsRecording(true);
        setRecordSeconds(0);
        const startedAt = Date.now();
        recordTimerRef.current = window.setInterval(() => {
          setRecordSeconds(Math.floor((Date.now() - startedAt) / 1000));
        }, 250);
        autoStopTimerRef.current = window.setTimeout(() => {
          stopRecording();
        }, maxSeconds * 1000);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to start recording.', 'error');
      }
    },
    [activeEffectId, activeFilterId, mode, onProceedToEditor, recordSeconds, showToast, stopRecording]
  );

  const executeShutter = useCallback(async () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (mode === 'create') {
      onProceedToEditor({
        kind: 'text',
        captureMode: 'create',
        filterId: activeFilterId,
        effectId: activeEffectId,
        openTool: 'text',
      });
      return;
    }
    if (mode === 'video') {
      startRecording(60, 'video');
      return;
    }
    if (mode === 'hands_free') {
      startRecording(15, 'hands_free');
      return;
    }
    if (mode === 'boomerang') {
      startRecording(2.4, 'boomerang');
      return;
    }
    if (mode === 'slow_motion') {
      startRecording(20, 'slow_motion');
      return;
    }
    if (mode === 'time_lapse') {
      startRecording(30, 'time_lapse');
      return;
    }

    const file = await capturePhotoFrame();
    if (!file) return;
    const url = URL.createObjectURL(file);
    const item: LocalMediaItem = {
      id: makeId('cam'),
      name: file.name,
      kind: 'photo',
      url,
      file,
      mimeType: file.type,
      sizeBytes: file.size,
      album: 'Camera',
      createdAtMs: Date.now(),
    };
    setLocalMedia((prev) => [item, ...prev]);

    if (mode === 'multi_capture') {
      setMultiCaptures((prev) => [...prev, item].slice(0, 8));
      showToast(`Captured slide ${multiCaptures.length + 1}/8`, 'success');
      return;
    }
    if (mode === 'layout') {
      const targetSlots = COLLAGE_LAYOUTS.find((l) => l.id === layoutId)?.slots || 2;
      const next = [...layoutShots, url].slice(0, targetSlots);
      setLayoutShots(next);
      if (next.length >= targetSlots) {
        setBuildingCollage(true);
        try {
          const collageFile = await composeCollageFile(next, layoutId);
          const collageUrl = URL.createObjectURL(collageFile);
          setLayoutShots([]);
          onProceedToEditor({
            kind: 'photo',
            captureMode: 'layout',
            primaryFile: collageFile,
            primaryUrl: collageUrl,
            filterId: activeFilterId,
            effectId: activeEffectId,
          });
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Collage failed.', 'error');
        } finally {
          setBuildingCollage(false);
        }
      }
      return;
    }

    onProceedToEditor({
      kind: 'photo',
      captureMode: mode,
      primaryFile: file,
      primaryUrl: url,
      filterId: activeFilterId,
      effectId: activeEffectId,
      openTool: mode === 'green_screen' ? 'ai' : undefined,
    });
  }, [
    activeEffectId,
    activeFilterId,
    capturePhotoFrame,
    isRecording,
    layoutId,
    layoutShots,
    mode,
    multiCaptures.length,
    onProceedToEditor,
    showToast,
    startRecording,
    stopRecording,
  ]);

  const handleShutterPress = () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (countdownSec > 0 && countdownLeft === null && mode !== 'create') {
      setCountdownLeft(countdownSec);
      let remaining = countdownSec;
      const id = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          window.clearInterval(id);
          setCountdownLeft(null);
          void executeShutter();
        } else {
          setCountdownLeft(remaining);
        }
      }, 1000);
      return;
    }
    void executeShutter();
  };

  // Gallery ingestion (permission-based native file picker)
  const handlePickDeviceFiles = (files: FileList | null, targetAlbum?: LocalMediaItem['album']) => {
    if (!files || files.length === 0) return;
    const added: LocalMediaItem[] = [];
    Array.from(files).forEach((file) => {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) return;
      const url = URL.createObjectURL(file);
      const id = makeId('gal');
      const item: LocalMediaItem = {
        id,
        name: file.name || (isVideo ? 'video.mp4' : 'photo.jpg'),
        kind: isVideo ? 'video' : 'photo',
        url,
        file,
        mimeType: file.type,
        sizeBytes: file.size,
        album: targetAlbum || (isVideo ? 'Videos' : 'Photos'),
        createdAtMs: file.lastModified || Date.now(),
      };
      added.push(item);
      if (isVideo) {
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.src = url;
        probe.onloadedmetadata = () => {
          if (Number.isFinite(probe.duration)) {
            setLocalMedia((prev) =>
              prev.map((m) => (m.id === id ? { ...m, durationSec: probe.duration } : m))
            );
          }
        };
      }
    });
    if (added.length > 0) {
      setLocalMedia((prev) => [...added, ...prev]);
      showToast(`Loaded ${added.length} item${added.length > 1 ? 's' : ''} into Story Gallery.`, 'success');
    }
  };

  const combinedGallery = useMemo(() => {
    const all = [...localMedia, ...cloudGallery];
    return all
      .filter((item) => {
        if (album === 'Photos' && item.kind !== 'photo') return false;
        if (album === 'Videos' && item.kind !== 'video') return false;
        if (album === 'Camera' && item.album !== 'Camera') return false;
        if (album === 'Collage' && item.album !== 'Collage') return false;
        if (album === 'Cloud' && item.album !== 'Cloud') return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return item.name.toLowerCase().includes(q) || item.album.toLowerCase().includes(q) || item.kind.includes(q);
        }
        return true;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [album, cloudGallery, localMedia, searchQuery]);

  const toggleSelectItem = (item: LocalMediaItem) => {
    if (!multiSelectMode) {
      onProceedToEditor({
        kind: item.kind,
        captureMode: item.kind === 'video' ? 'video' : 'photo',
        primaryFile: item.file,
        primaryUrl: item.url,
        filterId: activeFilterId,
        effectId: activeEffectId,
      });
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id].slice(0, 10)
    );
  };

  const handleSelectAll = () => {
    if (!multiSelectMode) setMultiSelectMode(true);
    if (selectedIds.length === Math.min(10, combinedGallery.length)) {
      setSelectedIds([]);
    } else {
      setSelectedIds(combinedGallery.slice(0, 10).map((m) => m.id));
    }
  };

  const handleUseSelectedGallery = async (asCollage = false) => {
    const items = selectedIds
      .map((id) => combinedGallery.find((m) => m.id === id))
      .filter((x): x is LocalMediaItem => Boolean(x));
    if (items.length === 0) return;

    if (asCollage) {
      const photos = items.filter((i) => i.kind === 'photo').map((i) => i.url);
      if (photos.length < 2) {
        showToast('Select at least 2 photos to create a collage.', 'info');
        return;
      }
      setBuildingCollage(true);
      try {
        const lid = photos.length >= 6 ? '6g' : photos.length >= 4 ? '4g' : photos.length === 3 ? '3t' : '2v';
        const file = await composeCollageFile(photos, lid);
        const url = URL.createObjectURL(file);
        onProceedToEditor({
          kind: 'photo',
          captureMode: 'layout',
          primaryFile: file,
          primaryUrl: url,
          filterId: activeFilterId,
          effectId: activeEffectId,
          openTool: 'collage',
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to build collage.', 'error');
      } finally {
        setBuildingCollage(false);
      }
      return;
    }

    const first = items[0];
    onProceedToEditor({
      kind: first.kind,
      captureMode: items.length > 1 ? 'multi_capture' : first.kind === 'video' ? 'video' : 'photo',
      primaryFile: first.file,
      primaryUrl: first.url,
      extraItems: items.slice(1),
      filterId: activeFilterId,
      effectId: activeEffectId,
    });
  };

  const handleScheduleLiveEvent = async () => {
    if (!user?.uid || !liveTitle.trim()) {
      showToast('Enter a title for your scheduled Live session.', 'info');
      return;
    }
    setSchedulingLive(true);
    try {
      await addDoc(collection(db, 'events'), {
        title: liveTitle.trim().slice(0, 100),
        description: 'Scheduled from NEXORA Story Studio LIVE tab. Requires WebRTC/RTMP streaming setup when broadcast begins.',
        location: 'NEXORA Live',
        startsAt: new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 16),
        privacy: 'friends',
        isLive: false,
        hostUid: user.uid,
        attendeesCount: 1,
        createdAt: serverTimestamp(),
      });
      setLiveTitle('');
      showToast('Live Event scheduled in NEXORA Events!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not schedule event.', 'error');
    } finally {
      setSchedulingLive(false);
    }
  };

  const visibleRailModes = showAllModes ? CAMERA_MODES : CAMERA_MODES.slice(0, 7);
  const currentModeInfo = CAMERA_MODES.find((m) => m.id === mode) || CAMERA_MODES[1];
  const lastThumb = localMedia[0]?.url || cloudGallery[0]?.url;
  const maxRecSec = mode === 'boomerang' ? 2.4 : mode === 'hands_free' ? 15 : mode === 'slow_motion' ? 20 : mode === 'time_lapse' ? 30 : 60;
  const recProgress = isRecording ? Math.min(1, recordSeconds / maxRecSec) : 0;

  return (
    <div className="relative w-full h-full bg-[#07080F] text-white flex flex-col select-none overflow-hidden">
      {/* Hidden native permission-based inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          handlePickDeviceFiles(e.target.files);
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={nativeCamInputRef}
        type="file"
        accept="image/*,video/*"
        capture={facing === 'user' ? 'user' : 'environment'}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            const url = URL.createObjectURL(f);
            onProceedToEditor({
              kind: f.type.startsWith('video/') ? 'video' : 'photo',
              captureMode: f.type.startsWith('video/') ? 'video' : 'photo',
              primaryFile: f,
              primaryUrl: url,
              filterId: activeFilterId,
              effectId: activeEffectId,
            });
          }
          e.currentTarget.value = '';
        }}
      />

      {/* ==================== STORY GALLERY VIEW ==================== */}
      {screen === 'gallery' ? (
        <div className="flex-1 flex flex-col min-h-0 bg-[#0A0B14]">
          {/* Header inspired by clean mobile Add-to-Story screen */}
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Story Studio"
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center">
              <h2 className="font-display font-bold text-base tracking-tight">Add to story</h2>
              <p className="text-[10px] text-white/55">NEXORA Story Studio 2040</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenVault('privacy')}
              aria-label="Story Privacy Settings"
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>

          {/* Quick-Access Creation Tiles (Templates, Music, Collage, Boomerang, AI Studio, Drafts, Archive) */}
          <div className="px-4 py-3 flex items-center gap-2.5 overflow-x-auto no-scrollbar border-b border-white/5">
            {[
              {
                label: 'Templates',
                icon: LayoutGrid,
                grad: 'from-purple-600/35 to-pink-500/25 border-purple-400/30',
                onClick: () =>
                  onProceedToEditor({ kind: 'text', captureMode: 'create', filterId: 'none', effectId: 'none', openTool: 'templates' }),
              },
              {
                label: 'Music',
                icon: Music2,
                grad: 'from-pink-600/35 to-orange-500/25 border-pink-400/30',
                onClick: () =>
                  onProceedToEditor({ kind: 'text', captureMode: 'create', filterId: 'none', effectId: 'none', openTool: 'music' }),
              },
              {
                label: 'Collage',
                icon: Grid3x3,
                grad: 'from-orange-500/35 to-amber-500/25 border-orange-400/30',
                onClick: () =>
                  onProceedToEditor({ kind: 'text', captureMode: 'layout', filterId: 'none', effectId: 'none', openTool: 'collage' }),
              },
              {
                label: 'Boomerang',
                icon: Repeat,
                grad: 'from-fuchsia-600/35 to-purple-500/25 border-fuchsia-400/30',
                onClick: () => {
                  setMode('boomerang');
                  setScreen('camera');
                },
              },
              {
                label: 'AI Studio',
                icon: Wand2,
                grad: 'from-violet-600/40 to-sky-500/25 border-violet-400/35',
                onClick: () =>
                  onProceedToEditor({ kind: 'text', captureMode: 'create', filterId: 'none', effectId: 'none', openTool: 'ai' }),
              },
              {
                label: 'Drafts',
                icon: FileText,
                grad: 'from-white/12 to-white/5 border-white/15',
                onClick: () => onOpenVault('drafts'),
              },
              {
                label: 'Archive',
                icon: Archive,
                grad: 'from-white/12 to-white/5 border-white/15',
                onClick: () => onOpenVault('archive'),
              },
            ].map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.label}
                  type="button"
                  onClick={tile.onClick}
                  className={`shrink-0 w-[82px] h-[74px] rounded-2xl bg-gradient-to-br ${tile.grad} border flex flex-col items-center justify-center gap-1.5 hover:scale-[1.02] active:scale-95 transition-transform`}
                >
                  <Icon className="w-5 h-5 text-white" />
                  <span className="text-[11px] font-semibold text-white/95">{tile.label}</span>
                </button>
              );
            })}
          </div>

          {/* Album selector, Search & Multi-select bar */}
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="relative">
                <select
                  value={album}
                  onChange={(e) => setAlbum(e.target.value as typeof album)}
                  className="appearance-none bg-white/10 hover:bg-white/15 text-white text-xs font-display font-bold pl-3 pr-7 py-2 rounded-xl focus:outline-none cursor-pointer"
                >
                  <option value="Recents" className="bg-zinc-900">Recents</option>
                  <option value="Photos" className="bg-zinc-900">Photos</option>
                  <option value="Videos" className="bg-zinc-900">Videos</option>
                  <option value="Camera" className="bg-zinc-900">Camera Folder</option>
                  <option value="Collage" className="bg-zinc-900">Collages</option>
                  <option value="Cloud" className="bg-zinc-900">My NEXORA Media</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-white/70 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-2 rounded-xl nexora-gradient text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Device Media</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMultiSelectMode((v) => !v);
                  setSelectedIds([]);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 border transition-colors ${
                  multiSelectMode
                    ? 'bg-purple-600 border-purple-400 text-white'
                    : 'bg-white/10 border-white/15 text-white/85 hover:bg-white/15'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Select
              </button>
              {combinedGallery.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="px-2.5 py-1.5 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/15 border border-white/15 inline-flex items-center gap-1"
                  title="Select or clear all"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  All
                </button>
              )}
            </div>
          </div>

          {/* Search bar */}
          <div className="px-4 pb-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-white/45 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search loaded photos, videos, or albums..."
                className="w-full bg-white/8 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-purple-400"
              />
            </div>
          </div>

          {/* 3-Column Media Grid */}
          <div className="flex-1 overflow-y-auto px-2 pb-24">
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-1.5">
              {/* Tile 1: Live Camera Shortcut */}
              <button
                type="button"
                onClick={() => setScreen('camera')}
                className="aspect-[3/4] rounded-xl bg-gradient-to-br from-purple-950 via-zinc-900 to-pink-950 border border-white/15 flex flex-col items-center justify-center gap-2 hover:border-purple-400/60 transition-colors"
              >
                <div className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center">
                  <Camera className="w-5 h-5 text-white" />
                </div>
                <span className="text-xs font-semibold">Camera</span>
              </button>

              {/* Tile 2: Permission-based Import Device Photos/Videos */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="aspect-[3/4] rounded-xl bg-white/5 border border-dashed border-white/25 flex flex-col items-center justify-center gap-1.5 px-2 text-center hover:bg-white/10 transition-colors"
              >
                <Plus className="w-6 h-6 text-pink-400" />
                <span className="text-[11px] font-semibold">Browse Files</span>
                <span className="text-[9px] text-white/50">Photos &amp; Videos</span>
              </button>

              {/* Media Items */}
              {combinedGallery.map((item) => {
                const selIdx = selectedIds.indexOf(item.id);
                const selected = selIdx >= 0;
                return (
                  <div
                    key={item.id}
                    className={`relative aspect-[3/4] rounded-xl overflow-hidden bg-zinc-900 group cursor-pointer border ${
                      selected ? 'border-purple-400 ring-2 ring-purple-500' : 'border-white/10'
                    }`}
                    onClick={() => toggleSelectItem(item)}
                  >
                    {item.kind === 'video' ? (
                      <video
                        src={item.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={item.url}
                        alt={item.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/75 to-transparent pointer-events-none" />
                    {item.kind === 'video' && (
                      <span className="absolute bottom-1.5 right-1.5 text-[10px] font-mono font-semibold bg-black/65 px-1.5 py-0.5 rounded">
                        {item.durationSec ? formatTimer(item.durationSec) : 'VID'}
                      </span>
                    )}
                    {item.album === 'Cloud' && (
                      <span className="absolute top-1.5 left-1.5 text-[9px] font-semibold bg-black/60 px-1.5 py-0.5 rounded text-white/80">
                        NEXORA
                      </span>
                    )}
                    {multiSelectMode && (
                      <span
                        className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center border ${
                          selected
                            ? 'bg-purple-600 border-white text-white'
                            : 'bg-black/45 border-white/80 text-transparent'
                        }`}
                      >
                        {selected ? selIdx + 1 : <Check className="w-3 h-3" />}
                      </span>
                    )}
                    {!multiSelectMode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewItem(item);
                        }}
                        className="absolute bottom-1.5 left-1.5 opacity-0 group-hover:opacity-100 text-[9px] font-semibold bg-black/70 px-1.5 py-0.5 rounded transition-opacity"
                      >
                        Preview
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {combinedGallery.length === 0 && (
              <div className="mt-8 mx-auto max-w-sm rounded-2xl bg-white/5 border border-white/10 p-5 text-center space-y-2">
                <ImageIcon className="w-7 h-7 text-purple-400 mx-auto" />
                <p className="text-sm font-semibold">No media loaded in this folder yet</p>
                <p className="text-xs text-white/60 leading-relaxed">
                  For your privacy, browsers only access device photos &amp; videos you grant permission to select. Tap{' '}
                  <span className="text-white font-semibold">Device Media</span> or open the live{' '}
                  <span className="text-white font-semibold">Camera</span>.
                </p>
              </div>
            )}
          </div>

          {/* Multi-select action bar */}
          {multiSelectMode && selectedIds.length > 0 && (
            <div className="absolute inset-x-0 bottom-0 p-3 bg-[#0E101C]/95 backdrop-blur-lg border-t border-white/15 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white/85">
                {selectedIds.length} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={buildingCollage}
                  onClick={() => void handleUseSelectedGallery(true)}
                  className="px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold"
                >
                  {buildingCollage ? 'Merging...' : 'Collage'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleUseSelectedGallery(false)}
                  className="px-4 py-2 rounded-xl nexora-gradient text-xs font-display font-bold inline-flex items-center gap-1"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Quick Preview Lightbox */}
          {previewItem && (
            <div
              className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
              onClick={() => setPreviewItem(null)}
            >
              <div
                className="w-full max-w-sm rounded-3xl overflow-hidden bg-zinc-950 border border-white/15"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="aspect-[9/16] max-h-[68vh] bg-black relative">
                  {previewItem.kind === 'video' ? (
                    <video src={previewItem.url} controls autoPlay playsInline className="w-full h-full object-contain" />
                  ) : (
                    <img src={previewItem.url} alt={previewItem.name} className="w-full h-full object-contain" />
                  )}
                </div>
                <div className="p-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{previewItem.name}</p>
                    <p className="text-[10px] text-white/55">
                      {previewItem.album} {previewItem.sizeBytes ? `· ${formatBytes(previewItem.sizeBytes)}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const target = previewItem;
                      setPreviewItem(null);
                      onProceedToEditor({
                        kind: target.kind,
                        captureMode: target.kind === 'video' ? 'video' : 'photo',
                        primaryFile: target.file,
                        primaryUrl: target.url,
                        filterId: activeFilterId,
                        effectId: activeEffectId,
                      });
                    }}
                    className="px-4 py-2 rounded-xl nexora-gradient text-xs font-bold shrink-0"
                  >
                    Use in Story
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ==================== FULL-SCREEN STORY CAMERA VIEW ==================== */
        <div className="flex-1 flex flex-col min-h-0 relative">
          {/* Camera viewport container */}
          <div className="relative flex-1 m-0 sm:m-2 sm:rounded-3xl overflow-hidden bg-[#0D0F1A] flex items-center justify-center">
            {/* Live Video Feed */}
            {mode === 'create' ? (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center"
                style={{
                  background: 'linear-gradient(135deg, #3B0764 0%, #7C3AED 40%, #EC4899 78%, #F97316 100%)',
                }}
              >
                <span className="w-16 h-16 rounded-3xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center mb-4">
                  <Type className="w-8 h-8 text-white" />
                </span>
                <h3 className="font-display font-extrabold text-2xl tracking-tight">Create Mode</h3>
                <p className="text-sm text-white/85 mt-1.5 max-w-xs">
                  Build typography stories, interactive polls, quizzes, templates, music cards &amp; AI-generated slides.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onProceedToEditor({
                      kind: 'text',
                      captureMode: 'create',
                      filterId: activeFilterId,
                      effectId: activeEffectId,
                      openTool: 'text',
                    })
                  }
                  className="mt-5 px-6 py-3 rounded-2xl bg-white text-zinc-950 font-display font-bold text-sm shadow-xl hover:scale-[1.02] transition-transform"
                >
                  Tap to Start Typing
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`absolute inset-0 w-full h-full object-cover transition-transform duration-150 ${
                    camStatus === 'ready' ? 'opacity-100' : 'opacity-0'
                  }`}
                  style={{
                    filter: getFilterCss(activeFilterId),
                    transform: `${facing === 'user' && mirrorFront ? 'scaleX(-1) ' : ''}${
                      !zoomRange.native && zoom > 1 ? `scale(${zoom})` : ''
                    }`,
                  }}
                />
                <StoryEffectOverlay effectId={activeEffectId} />

                {/* Screen flash overlay for front-facing flash */}
                {screenFlashActive && <div className="absolute inset-0 bg-white z-40" />}

                {/* 3x3 Rule-of-thirds grid */}
                {showGrid && camStatus === 'ready' && (
                  <div className="pointer-events-none absolute inset-0 z-[5] grid grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }).map((_, i) => (
                      <div key={i} className="border border-white/20" />
                    ))}
                  </div>
                )}

                {/* Dual Camera honest hardware badge / PiP */}
                {mode === 'dual_camera' && camStatus === 'ready' && (
                  <div className="absolute top-20 right-4 z-10 w-28 aspect-[3/4] rounded-2xl overflow-hidden border-2 border-white/80 bg-zinc-950/90 shadow-xl flex flex-col items-center justify-center p-2 text-center">
                    <SplitSquareHorizontal className="w-5 h-5 text-purple-400 mb-1" />
                    <p className="text-[9px] font-semibold leading-tight">
                      {videoDeviceCount >= 2 ? 'Experimental Multi-Cam' : '1 Camera Detected'}
                    </p>
                    <p className="text-[8px] text-white/60 mt-0.5 leading-tight">
                      Simultaneous dual lens needs native Android CameraX.
                    </p>
                  </div>
                )}

                {/* Green Screen experimental pill */}
                {mode === 'green_screen' && camStatus === 'ready' && (
                  <div className="absolute top-20 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/50 backdrop-blur-md text-[11px] font-semibold text-emerald-200">
                    Green Screen · Chroma Lab (Experimental)
                  </div>
                )}

                {/* Layout progress preview */}
                {mode === 'layout' && (
                  <div className="absolute top-20 right-4 z-10 bg-black/60 backdrop-blur-md rounded-2xl p-2 border border-white/15 space-y-1.5">
                    <div className="flex items-center gap-1">
                      {COLLAGE_LAYOUTS.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => {
                            setLayoutId(l.id);
                            setLayoutShots([]);
                          }}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            layoutId === l.id ? 'bg-purple-600 text-white' : 'bg-white/10 text-white/70'
                          }`}
                        >
                          {l.slots}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-white/80 text-center">
                      {layoutShots.length}/{COLLAGE_LAYOUTS.find((l) => l.id === layoutId)?.slots || 2} shots
                    </p>
                  </div>
                )}

                {/* Permission Denied / Unavailable Fallback */}
                {camStatus !== 'ready' && (
                  <div className="relative z-10 max-w-xs mx-auto p-6 rounded-3xl bg-zinc-900/90 border border-white/15 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-purple-500/20 text-purple-300 mx-auto flex items-center justify-center">
                      {camStatus === 'requesting' ? (
                        <Camera className="w-6 h-6 animate-pulse" />
                      ) : (
                        <AlertCircle className="w-6 h-6 text-orange-400" />
                      )}
                    </div>
                    <h3 className="font-display font-bold text-base">
                      {camStatus === 'requesting'
                        ? 'Starting camera...'
                        : camStatus === 'denied'
                          ? 'Camera Permission Needed'
                          : 'Camera Not Active'}
                    </h3>
                    {camError && <p className="text-xs text-white/65 leading-relaxed">{camError}</p>}
                    {camStatus !== 'requesting' && (
                      <div className="flex flex-col gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void startCamera()}
                          className="w-full py-2.5 rounded-xl nexora-gradient text-xs font-bold"
                        >
                          Retry Camera Access
                        </button>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => nativeCamInputRef.current?.click()}
                            className="py-2 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold"
                          >
                            Device Camera
                          </button>
                          <button
                            type="button"
                            onClick={() => setScreen('gallery')}
                            className="py-2 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold"
                          >
                            Open Gallery
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* LIVE Tab Honest Streaming Backend Overlay */}
            {bottomTab === 'LIVE' && (
              <div className="absolute inset-0 z-30 bg-black/80 backdrop-blur-md flex items-center justify-center p-5">
                <div className="w-full max-w-sm rounded-3xl bg-[#131624] border border-white/15 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-300 text-[11px] font-bold">
                      <Radio className="w-3.5 h-3.5" /> LIVE STREAMING
                    </span>
                    <button
                      type="button"
                      onClick={() => setBottomTab('STORY')}
                      className="text-xs text-white/60 hover:text-white"
                    >
                      Back to Story
                    </button>
                  </div>
                  <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 p-3 flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-100/90 leading-relaxed">
                      Public multi-viewer live video requires a dedicated RTMP / SFU streaming server (e.g. LiveKit, Mux, or Agora) and broadcaster permissions. Schedule a real Live Event below so friends get ready.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-white/80">Schedule a NEXORA Live Event</label>
                    <input
                      type="text"
                      value={liveTitle}
                      onChange={(e) => setLiveTitle(e.target.value)}
                      placeholder="e.g. Matchday Q&A with friends"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-purple-400"
                    />
                    <button
                      type="button"
                      disabled={schedulingLive}
                      onClick={() => void handleScheduleLiveEvent()}
                      className="w-full py-2.5 rounded-xl nexora-gradient text-xs font-display font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      {schedulingLive ? 'Scheduling...' : 'Schedule Live Event'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Full-screen Countdown Number */}
            {countdownLeft !== null && (
              <div className="absolute inset-0 z-30 bg-black/40 flex items-center justify-center pointer-events-none">
                <span className="font-display font-black text-8xl text-white drop-shadow-[0_0_24px_rgba(168,85,247,0.9)] animate-ping">
                  {countdownLeft}
                </span>
              </div>
            )}

            {/* TOP CAMERA BAR: Close | Flash | Timer/Recording | Settings */}
            <div className="absolute inset-x-0 top-0 z-20 p-3.5 sm:p-4 flex items-center justify-between bg-gradient-to-b from-black/70 via-black/30 to-transparent">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close camera"
                className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-md border border-white/15 flex items-center justify-center hover:bg-black/65"
              >
                <X className="w-5 h-5" />
              </button>

              {isRecording ? (
                <div className="px-3.5 py-1.5 rounded-full bg-rose-600/90 text-white text-xs font-mono font-bold inline-flex items-center gap-2 shadow-lg">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  {formatTimer(recordSeconds)} / {formatTimer(maxRecSec)}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFlashMode((f) => (f === 'off' ? 'on' : f === 'on' ? 'auto' : 'off'))
                    }
                    title={`Flash: ${flashMode.toUpperCase()}`}
                    className={`h-10 px-3 rounded-full backdrop-blur-md border flex items-center gap-1 text-xs font-semibold ${
                      flashMode === 'on'
                        ? 'bg-amber-400 text-zinc-950 border-amber-300'
                        : 'bg-black/45 text-white border-white/15'
                    }`}
                  >
                    {flashMode === 'off' ? <ZapOff className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                    <span className="uppercase text-[10px]">{flashMode}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCountdownSec((c) => (c === 0 ? 3 : c === 3 ? 10 : 0))}
                    title="Countdown timer"
                    className={`h-10 px-3 rounded-full backdrop-blur-md border flex items-center gap-1 text-xs font-semibold ${
                      countdownSec > 0
                        ? 'bg-purple-600 text-white border-purple-400'
                        : 'bg-black/45 text-white border-white/15'
                    }`}
                  >
                    <Timer className="w-4 h-4" />
                    {countdownSec > 0 && <span className="text-[10px]">{countdownSec}s</span>}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                aria-label="Camera settings"
                className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-md border border-white/15 flex items-center justify-center hover:bg-black/65"
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>

            {/* LEFT VERTICAL CAMERA MODE RAIL */}
            <div className="absolute left-3 top-1/2 -translate-y-1/2 z-20 flex flex-col items-start gap-1.5 max-h-[60vh] overflow-y-auto no-scrollbar py-1">
              {visibleRailModes.map((m) => {
                const Icon = m.icon;
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMode(m.id);
                      if (m.id === 'layout') setLayoutShots([]);
                    }}
                    className={`group flex items-center gap-2 pr-2.5 pl-2 py-1.5 rounded-full backdrop-blur-md transition-all ${
                      active
                        ? 'bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 text-white shadow-lg'
                        : 'bg-black/45 text-white/85 hover:bg-black/65'
                    }`}
                    title={m.hint}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="text-[11px] font-semibold whitespace-nowrap">{m.short}</span>
                    {m.experimental && (
                      <span className="text-[8px] uppercase px-1 rounded bg-white/20">Lab</span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowAllModes((v) => !v)}
                className="px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md text-[10px] font-semibold text-white/80 hover:text-white inline-flex items-center gap-1"
              >
                <ChevronDown className={`w-3 h-3 transition-transform ${showAllModes ? 'rotate-180' : ''}`} />
                {showAllModes ? 'Less' : 'More'}
              </button>
            </div>

            {/* RIGHT ZOOM SLIDER (when camera active) */}
            {camStatus === 'ready' && mode !== 'create' && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2 bg-black/40 backdrop-blur-md rounded-full py-2.5 px-1.5 border border-white/15">
                <span className="text-[10px] font-mono font-bold text-white">{zoom.toFixed(1)}×</span>
                <input
                  type="range"
                  min={zoomRange.min}
                  max={zoomRange.max}
                  step={0.1}
                  value={zoom}
                  onChange={(e) => setZoom(parseFloat(e.target.value))}
                  aria-label="Camera zoom"
                  className="h-24 w-4 accent-purple-500 cursor-pointer"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                />
                <button
                  type="button"
                  onClick={() => setShowGrid((g) => !g)}
                  title="Toggle 3x3 Grid"
                  className={`p-1 rounded-full ${showGrid ? 'text-purple-400' : 'text-white/70'}`}
                >
                  <Grid3x3 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* MULTI-CAPTURE TRAY */}
            {mode === 'multi_capture' && multiCaptures.length > 0 && (
              <div className="absolute inset-x-4 bottom-40 z-20 flex items-center justify-between gap-2 bg-black/65 backdrop-blur-md rounded-2xl p-2 border border-white/15">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {multiCaptures.map((mc, i) => (
                    <div key={mc.id} className="relative w-10 h-12 rounded-lg overflow-hidden shrink-0 border border-white/25">
                      <img src={mc.url} alt={`Shot ${i + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setMultiCaptures((prev) => prev.filter((x) => x.id !== mc.id))}
                        className="absolute top-0.5 right-0.5 bg-black/70 rounded-full p-0.5"
                      >
                        <Trash2 className="w-2.5 h-2.5 text-red-400" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const [first, ...rest] = multiCaptures;
                    onProceedToEditor({
                      kind: 'photo',
                      captureMode: 'multi_capture',
                      primaryFile: first.file,
                      primaryUrl: first.url,
                      extraItems: rest,
                      filterId: activeFilterId,
                      effectId: activeEffectId,
                    });
                  }}
                  className="px-3.5 py-2 rounded-xl nexora-gradient text-xs font-bold shrink-0 inline-flex items-center gap-1"
                >
                  Edit ({multiCaptures.length}) <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* BOTTOM CAPTURE CONTROLS: Hint + Effects Carousel + Gallery | Shutter | Flip */}
            <div className="absolute inset-x-0 bottom-0 z-20 pt-8 pb-4 px-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent space-y-3">
              {/* Active mode hint */}
              <p className="text-center text-[11px] text-white/75 font-medium truncate">
                <span className="font-bold text-white">{currentModeInfo.label}</span> · {currentModeInfo.hint}
              </p>

              {/* Recent Camera Effects & Filters Carousel */}
              {mode !== 'create' && (
                <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto no-scrollbar px-2">
                  {recentEffects.map((eid) => {
                    const eff = STORY_EFFECTS.find((e) => e.id === eid);
                    if (!eff) return null;
                    const active = activeEffectId === eff.id;
                    return (
                      <button
                        key={eff.id}
                        type="button"
                        onClick={() => registerEffect(eff.id)}
                        className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-all ${
                          active
                            ? 'bg-white text-zinc-950 border-white shadow'
                            : 'bg-black/45 text-white/80 border-white/15 hover:bg-black/65'
                        }`}
                      >
                        {eff.icon} {eff.label}
                      </button>
                    );
                  })}
                  {STORY_FILTERS.slice(1, 7).map((flt) => {
                    const active = activeFilterId === flt.id;
                    return (
                      <button
                        key={flt.id}
                        type="button"
                        onClick={() => setActiveFilterId(active ? 'none' : flt.id)}
                        className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-semibold border inline-flex items-center gap-1 transition-all ${
                          active
                            ? 'bg-purple-600 text-white border-purple-300'
                            : 'bg-black/45 text-white/80 border-white/15 hover:bg-black/65'
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full" style={{ background: flt.dot }} />
                        {flt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Shutter Row */}
              <div className="flex items-center justify-between max-w-sm mx-auto pt-1">
                {/* Gallery Shortcut */}
                <button
                  type="button"
                  onClick={() => setScreen('gallery')}
                  className="w-12 h-12 rounded-2xl overflow-hidden border-2 border-white/75 bg-white/10 flex items-center justify-center hover:scale-105 transition-transform"
                  aria-label="Open Story Gallery"
                >
                  {lastThumb ? (
                    <img src={lastThumb} alt="Gallery" className="w-full h-full object-cover" />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-white" />
                  )}
                </button>

                {/* Primary Shutter / Record Button with SVG progress ring */}
                <button
                  type="button"
                  disabled={buildingCollage}
                  onClick={handleShutterPress}
                  aria-label={isRecording ? 'Stop recording' : 'Capture story'}
                  className="relative w-20 h-20 rounded-full flex items-center justify-center active:scale-95 transition-transform"
                >
                  <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 84 84">
                    <circle
                      cx="42"
                      cy="42"
                      r="38"
                      fill="none"
                      stroke="rgba(255,255,255,0.35)"
                      strokeWidth="4"
                    />
                    {isRecording && (
                      <circle
                        cx="42"
                        cy="42"
                        r="38"
                        fill="none"
                        stroke="url(#nexoraShutterGrad)"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 38}
                        strokeDashoffset={2 * Math.PI * 38 * (1 - recProgress)}
                      />
                    )}
                    <defs>
                      <linearGradient id="nexoraShutterGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#7C3AED" />
                        <stop offset="50%" stopColor="#EC4899" />
                        <stop offset="100%" stopColor="#F97316" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <span
                    className={`transition-all duration-150 ${
                      isRecording
                        ? 'w-7 h-7 rounded-lg bg-rose-500 shadow-lg shadow-rose-500/50'
                        : ['video', 'hands_free', 'boomerang', 'slow_motion', 'time_lapse'].includes(mode)
                          ? 'w-16 h-16 rounded-full nexora-gradient border-4 border-white'
                          : 'w-16 h-16 rounded-full bg-white'
                    }`}
                  />
                </button>

                {/* Front / Back Camera Switch */}
                <button
                  type="button"
                  onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
                  aria-label="Switch front and back camera"
                  className="w-12 h-12 rounded-full bg-black/50 backdrop-blur-md border border-white/20 flex items-center justify-center hover:bg-black/70 active:rotate-180 transition-all duration-300"
                >
                  <RefreshCw className="w-5 h-5 text-white" />
                </button>
              </div>
            </div>

            {/* CAMERA SETTINGS SHEET */}
            {settingsOpen && (
              <div className="absolute inset-x-3 top-16 z-30 max-w-xs ml-auto rounded-3xl bg-[#131624]/95 backdrop-blur-xl border border-white/15 p-4 space-y-3 shadow-2xl">
                <div className="flex items-center justify-between">
                  <h4 className="font-display font-bold text-sm">Camera &amp; Story Settings</h4>
                  <button type="button" onClick={() => setSettingsOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/80">Video Resolution</span>
                  <div className="flex gap-1">
                    {(['720p', '1080p'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setHdPreset(r)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold ${
                          hdPreset === r ? 'bg-purple-600 text-white' : 'bg-white/10 text-white/70'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-white/80">Mirror Front Camera</span>
                  <input
                    type="checkbox"
                    checked={mirrorFront}
                    onChange={(e) => setMirrorFront(e.target.checked)}
                    className="accent-purple-500"
                  />
                </label>
                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-white/80">Rule of Thirds Grid</span>
                  <input
                    type="checkbox"
                    checked={showGrid}
                    onChange={(e) => setShowGrid(e.target.checked)}
                    className="accent-purple-500"
                  />
                </label>
                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-white/80">Auto-Compress Images</span>
                  <input
                    type="checkbox"
                    checked={settings.autoCompress}
                    onChange={(e) => onUpdateSettings({ autoCompress: e.target.checked })}
                    className="accent-purple-500"
                  />
                </label>
                <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsOpen(false);
                      onOpenVault('drafts');
                    }}
                    className="py-2 rounded-xl bg-white/10 hover:bg-white/15 text-[11px] font-semibold"
                  >
                    Drafts
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsOpen(false);
                      onOpenVault('privacy');
                    }}
                    className="py-2 rounded-xl bg-white/10 hover:bg-white/15 text-[11px] font-semibold"
                  >
                    Privacy Controls
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ==================== BOTTOM CAMERA NAVIGATION: POST | STORY | REELS | LIVE ==================== */}
          <div className="shrink-0 bg-[#07080F] px-4 py-3 pb-safe flex items-center justify-center gap-6 border-t border-white/10">
            {(['POST', 'STORY', 'REELS', 'LIVE'] as BottomCaptureTab[]).map((tab) => {
              const active = bottomTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    if (tab === 'POST' || tab === 'REELS') {
                      if (onSwitchMainDestination) {
                        onSwitchMainDestination(tab);
                        return;
                      }
                    }
                    setBottomTab(tab);
                  }}
                  className={`relative text-xs font-display font-extrabold tracking-widest transition-all ${
                    active ? 'text-white scale-105' : 'text-white/45 hover:text-white/75'
                  }`}
                >
                  {tab}
                  {active && (
                    <span className="block h-0.5 w-full rounded-full nexora-gradient mt-1" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
