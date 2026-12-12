import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  RefreshCw,
  MonitorUp,
  Minimize2,
  Maximize2,
  Maximize,
  Minimize,
  MoveDiagonal2,
} from 'lucide-react';
import { useNexora } from '../context/NexoraContext';
import { Avatar } from './Avatar';

type PipCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
type PipSizePreset = 'S' | 'M' | 'L';

const PRESET_WIDTHS: Record<PipSizePreset, number> = {
  S: 96,
  M: 128,
  L: 168,
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function clampPipDimensions(width: number, vw: number, vh: number): { width: number; height: number } {
  const maxWidth = Math.max(88, Math.min(220, Math.floor(vw * 0.42)));
  const clampedW = Math.max(88, Math.min(maxWidth, Math.round(width)));
  const rawH = Math.round((clampedW * 4) / 3);
  const maxAvailableH = Math.max(108, vh - 220);
  if (rawH > maxAvailableH) {
    const adjustedW = Math.max(80, Math.floor((maxAvailableH * 3) / 4));
    return { width: adjustedW, height: maxAvailableH };
  }
  return { width: clampedW, height: rawH };
}

export function computeCornerCoords(
  corner: PipCorner,
  width: number,
  height: number,
  vw: number,
  vh: number
): { x: number; y: number } {
  const padX = 12;
  const topSafe = 80;
  const bottomSafe = 124;
  const maxX = Math.max(padX, vw - width - padX);
  const maxY = Math.max(topSafe, vh - height - bottomSafe);

  switch (corner) {
    case 'top-left':
      return { x: padX, y: topSafe };
    case 'top-right':
      return { x: maxX, y: topSafe };
    case 'bottom-left':
      return { x: padX, y: maxY };
    case 'bottom-right':
    default:
      return { x: maxX, y: maxY };
  }
}

export function CallOverlay() {
  const {
    activeCall,
    localStream,
    remoteStream,
    acceptCall,
    declineCall,
    endCall,
    toggleCallMute,
    toggleCallCamera,
    toggleCallSpeaker,
    switchCallCamera,
    toggleScreenShare,
    upgradeCallToVideo,
    setCallMinimized,
  } = useNexora();

  const overlayRef = useRef<HTMLDivElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    vw: typeof window !== 'undefined' ? window.innerWidth : 390,
    vh: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const [pipCorner, setPipCorner] = useState<PipCorner>('bottom-right');
  const [pipWidth, setPipWidth] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 480 ? 112 : 136
  );
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);

  const dragStateRef = useRef<{
    mode: 'move' | 'resize' | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
  }>({ mode: null, startX: 0, startY: 0, origX: 0, origY: 0, origW: 120 });

  useEffect(() => {
    const handleResize = () => {
      setViewport({ vw: window.innerWidth, vh: window.innerHeight });
    };
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, []);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, activeCall?.minimized, activeCall?.mode, activeCall?.isCameraOff]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.muted = activeCall ? !activeCall.isSpeakerOn : false;
    }
  }, [remoteStream, activeCall?.isSpeakerOn, activeCall?.minimized, activeCall?.mode]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
        return;
      }
      if (overlayRef.current?.requestFullscreen) {
        await overlayRef.current.requestFullscreen();
        setIsFullscreen(true);
        return;
      }
      setIsFullscreen((v) => !v);
    } catch {
      // Fallback visual expanded state if iframe restricts native fullscreen
      setIsFullscreen((v) => !v);
    }
  }, []);

  const dims = clampPipDimensions(pipWidth, viewport.vw, viewport.vh);
  const cornerCoords = computeCornerCoords(pipCorner, dims.width, dims.height, viewport.vw, viewport.vh);
  const activePipPos = dragPos ?? cornerCoords;

  const handlePipMoveStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode: 'move',
      startX: e.clientX,
      startY: e.clientY,
      origX: activePipPos.x,
      origY: activePipPos.y,
      origW: dims.width,
    };
  };

  const handlePipResizeStart = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode: 'resize',
      startX: e.clientX,
      startY: e.clientY,
      origX: activePipPos.x,
      origY: activePipPos.y,
      origW: dims.width,
    };
  };

  const handlePipPointerMove = (e: React.PointerEvent) => {
    const st = dragStateRef.current;
    if (!st.mode) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (st.mode === 'move') {
      const nextX = Math.max(12, Math.min(viewport.vw - dims.width - 12, st.origX + dx));
      const nextY = Math.max(76, Math.min(viewport.vh - dims.height - 116, st.origY + dy));
      setDragPos({ x: nextX, y: nextY });
    } else if (st.mode === 'resize') {
      const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      const nextW = clampPipDimensions(st.origW + (pipCorner.endsWith('right') ? -delta : delta), viewport.vw, viewport.vh).width;
      setPipWidth(nextW);
    }
  };

  const handlePipPointerEnd = (e: React.PointerEvent) => {
    const st = dragStateRef.current;
    if (!st.mode) return;
    if (st.mode === 'move') {
      const currentPos = dragPos ?? cornerCoords;
      const centerX = currentPos.x + dims.width / 2;
      const centerY = currentPos.y + dims.height / 2;
      const horiz = centerX < viewport.vw / 2 ? 'left' : 'right';
      const vert = centerY < viewport.vh / 2 ? 'top' : 'bottom';
      const nextCorner = `${vert}-${horiz}` as PipCorner;
      setPipCorner(nextCorner);
      setDragPos(null);
    }
    dragStateRef.current.mode = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const cyclePipSizePreset = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (dims.width < 112) setPipWidth(PRESET_WIDTHS.M);
    else if (dims.width < 150) setPipWidth(PRESET_WIDTHS.L);
    else setPipWidth(PRESET_WIDTHS.S);
  };

  if (!activeCall) return null;

  const currentPresetLabel: PipSizePreset =
    dims.width < 112 ? 'S' : dims.width < 150 ? 'M' : 'L';

  const statusLabel =
    activeCall.phase === 'calling'
      ? 'Calling...'
      : activeCall.phase === 'ringing'
      ? activeCall.direction === 'incoming'
        ? `Incoming ${activeCall.mode} call`
        : 'Ringing...'
      : activeCall.phase === 'connecting'
      ? 'Connecting...'
      : activeCall.phase === 'reconnecting'
      ? 'Reconnecting...'
      : activeCall.phase === 'connected'
      ? `Connected · ${formatDuration(activeCall.durationSeconds)}`
      : 'Call ended';

  // Minimized floating bar so call continues while navigating
  if (activeCall.minimized) {
    return (
      <div className="fixed top-4 right-4 z-50 flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[#131622] text-white border border-purple-500/40 shadow-2xl max-w-[92vw]">
        <audio ref={remoteAudioRef} autoPlay playsInline />
        <Avatar src={activeCall.peerPhoto} name={activeCall.peerName} size="sm" />
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate max-w-[130px]">{activeCall.peerName}</p>
          <p className="text-xs text-pink-400 font-mono tabular-nums truncate">{statusLabel}</p>
        </div>
        <button
          onClick={() => setCallMinimized(false)}
          aria-label="Expand call"
          className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          onClick={() => endCall('ended')}
          aria-label="End call"
          className="min-w-[40px] min-h-[40px] rounded-xl bg-red-600 hover:bg-red-500 flex items-center justify-center transition-colors"
        >
          <PhoneOff className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 bg-[#0B0D14] text-white flex flex-col justify-between overflow-hidden select-none"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Remote video background when in video call */}
      {activeCall.mode === 'video' && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Subtle gradient scrim for legibility */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/25 to-black/90 pointer-events-none" />

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between px-4 sm:px-6 py-4">
        <div className="min-w-0 pr-3">
          <p className="font-display font-bold text-base sm:text-lg truncate">{activeCall.peerName}</p>
          <p className="text-xs text-zinc-300 font-mono tabular-nums truncate">
            {statusLabel}
            {activeCall.statusNote ? ` · ${activeCall.statusNote}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {activeCall.mode === 'video' && (
            <button
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen video call'}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center transition-colors"
            >
              {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
            </button>
          )}
          <button
            onClick={() => setCallMinimized(true)}
            aria-label="Minimize call"
            title="Minimize call"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center transition-colors"
          >
            <Minimize2 className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Center avatar when audio call or before video connects */}
      {(activeCall.mode === 'audio' || activeCall.phase !== 'connected') && (
        <div className="relative z-10 flex flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="relative">
            {(activeCall.phase === 'calling' || activeCall.phase === 'ringing') && (
              <span className="absolute -inset-3 rounded-full border-2 border-pink-400/50 animate-ping" />
            )}
            <div className="p-1.5 rounded-full nexora-ring relative">
              <Avatar src={activeCall.peerPhoto} name={activeCall.peerName} size="2xl" />
            </div>
          </div>
          <h2 className="font-display font-bold text-2xl">{activeCall.peerName}</h2>
          <p className="text-sm text-zinc-300 font-medium">{statusLabel}</p>
        </div>
      )}

      {/* Movable & Resizable Self-Video PIP */}
      {activeCall.mode === 'video' && localStream && !activeCall.isCameraOff && (
        <div
          onPointerDown={handlePipMoveStart}
          onPointerMove={handlePipPointerMove}
          onPointerUp={handlePipPointerEnd}
          onPointerCancel={handlePipPointerEnd}
          style={{
            left: `${activePipPos.x}px`,
            top: `${activePipPos.y}px`,
            width: `${dims.width}px`,
            height: `${dims.height}px`,
            touchAction: 'none',
          }}
          className="fixed z-30 rounded-2xl overflow-hidden border border-white/30 shadow-2xl bg-black cursor-grab active:cursor-grabbing group"
        >
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className={`w-full h-full object-cover ${activeCall.facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
          />
          {/* Top-left size preset badge (S/M/L) */}
          <button
            type="button"
            onClick={cyclePipSizePreset}
            title="Resize self preview (S / M / L)"
            aria-label="Cycle self video size"
            className="absolute top-1.5 left-1.5 min-w-[26px] h-[26px] px-1.5 rounded-lg bg-black/65 hover:bg-black/85 text-[10px] font-bold text-white border border-white/20 flex items-center justify-center"
          >
            {currentPresetLabel}
          </button>
          {/* Top-right Front/Back camera switch directly on PIP */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              switchCallCamera();
            }}
            title="Switch front/back camera"
            aria-label="Flip camera"
            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/65 hover:bg-black/85 text-white border border-white/20 flex items-center justify-center"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {/* Interactive drag-resize handle */}
          <button
            type="button"
            onPointerDown={handlePipResizeStart}
            onPointerMove={handlePipPointerMove}
            onPointerUp={handlePipPointerEnd}
            onPointerCancel={handlePipPointerEnd}
            aria-label="Drag to resize self preview"
            title="Drag to resize"
            style={{ touchAction: 'none' }}
            className="absolute bottom-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/65 hover:bg-purple-600/90 text-white border border-white/20 flex items-center justify-center cursor-nwse-resize"
          >
            <MoveDiagonal2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bottom controls */}
      <div className="relative z-20 px-4 sm:px-6 pb-8 sm:pb-10 pt-4 flex items-center justify-center flex-wrap gap-2.5 sm:gap-4">
        {activeCall.direction === 'incoming' && activeCall.phase === 'ringing' ? (
          <>
            <button
              onClick={declineCall}
              className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center shadow-lg transition-transform active:scale-95"
              aria-label="Decline call"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
            <button
              onClick={acceptCall}
              className="w-16 h-16 rounded-full nexora-gradient flex items-center justify-center shadow-lg transition-transform active:scale-95"
              aria-label="Accept call"
            >
              {activeCall.mode === 'video' ? <Video className="w-7 h-7" /> : <Phone className="w-7 h-7" />}
            </button>
          </>
        ) : (
          <>
            <button
              onClick={toggleCallMute}
              aria-label={activeCall.isMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`min-w-[48px] min-h-[48px] w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center transition-colors ${
                activeCall.isMuted ? 'bg-white text-zinc-950' : 'bg-white/15 hover:bg-white/25'
              }`}
            >
              {activeCall.isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              onClick={toggleCallSpeaker}
              aria-label="Toggle speaker"
              className={`min-w-[48px] min-h-[48px] w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center transition-colors ${
                !activeCall.isSpeakerOn ? 'bg-white text-zinc-950' : 'bg-white/15 hover:bg-white/25'
              }`}
            >
              {activeCall.isSpeakerOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>

            {activeCall.mode === 'audio' ? (
              <button
                onClick={upgradeCallToVideo}
                title="Convert to Video Call"
                aria-label="Convert to video call"
                className="min-h-[48px] px-4 rounded-full bg-purple-600/80 hover:bg-purple-600 flex items-center gap-2 text-xs font-semibold transition-colors"
              >
                <Video className="w-4 h-4" />
                <span>Video</span>
              </button>
            ) : (
              <>
                <button
                  onClick={toggleCallCamera}
                  aria-label="Toggle camera"
                  className={`min-w-[48px] min-h-[48px] w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center transition-colors ${
                    activeCall.isCameraOff ? 'bg-white text-zinc-950' : 'bg-white/15 hover:bg-white/25'
                  }`}
                >
                  {activeCall.isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>
                <button
                  onClick={switchCallCamera}
                  aria-label="Switch front/back camera"
                  className="min-w-[48px] min-h-[48px] w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
                <button
                  onClick={toggleScreenShare}
                  aria-label="Share screen"
                  className={`min-w-[48px] min-h-[48px] w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center transition-colors ${
                    activeCall.isScreenSharing ? 'bg-orange-500 text-white' : 'bg-white/15 hover:bg-white/25'
                  }`}
                >
                  <MonitorUp className="w-5 h-5" />
                </button>
              </>
            )}

            <button
              onClick={() => endCall('ended')}
              aria-label="End call"
              className="min-w-[56px] min-h-[56px] w-14 h-14 sm:w-15 sm:h-15 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center shadow-lg transition-transform active:scale-95"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
