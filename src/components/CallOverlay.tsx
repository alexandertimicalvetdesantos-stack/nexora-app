import { useEffect, useRef } from 'react';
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
} from 'lucide-react';
import { useNexora } from '../context/NexoraContext';
import { Avatar } from './Avatar';

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, activeCall?.minimized, activeCall?.mode]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.muted = activeCall ? !activeCall.isSpeakerOn : false;
    }
  }, [remoteStream, activeCall?.isSpeakerOn, activeCall?.minimized, activeCall?.mode]);

  if (!activeCall) return null;

  const statusLabel =
    activeCall.phase === 'ringing'
      ? activeCall.direction === 'incoming'
        ? `Incoming ${activeCall.mode} call`
        : 'Ringing...'
      : activeCall.phase === 'connecting'
      ? 'Establishing WebRTC media...'
      : activeCall.phase === 'reconnecting'
      ? 'Reconnecting...'
      : activeCall.phase === 'connected'
      ? `Connected · ${formatDuration(activeCall.durationSeconds)}`
      : 'Call ended';

  // Minimized floating bar so call continues while navigating
  if (activeCall.minimized) {
    return (
      <div className="fixed top-4 right-4 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[#131622] text-white border border-purple-500/40 shadow-2xl">
        <audio ref={remoteAudioRef} autoPlay playsInline />
        <Avatar src={activeCall.peerPhoto} name={activeCall.peerName} size="sm" />
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate max-w-[140px]">{activeCall.peerName}</p>
          <p className="text-xs text-pink-400 font-mono tabular-nums">{statusLabel}</p>
        </div>
        <button
          onClick={() => setCallMinimized(false)}
          aria-label="Expand call"
          className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          onClick={() => endCall('ended')}
          aria-label="End call"
          className="p-2 rounded-xl bg-red-600 hover:bg-red-500 transition-colors"
        >
          <PhoneOff className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0D14] text-white flex flex-col justify-between overflow-hidden">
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
      <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/25 to-black/85 pointer-events-none" />

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between px-6 py-5">
        <div>
          <p className="font-display font-bold text-lg">{activeCall.peerName}</p>
          <p className="text-xs text-zinc-300 font-mono tabular-nums">
            {statusLabel}
            {activeCall.statusNote ? ` · ${activeCall.statusNote}` : ''}
          </p>
        </div>
        <button
          onClick={() => setCallMinimized(true)}
          aria-label="Minimize call"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center transition-colors"
        >
          <Minimize2 className="w-5 h-5" />
        </button>
      </div>

      {/* Center avatar when audio call or before video connects */}
      {(activeCall.mode === 'audio' || activeCall.phase !== 'connected') && (
        <div className="relative z-10 flex flex-col items-center justify-center gap-4 px-6">
          <div className="p-1.5 rounded-full nexora-ring">
            <Avatar src={activeCall.peerPhoto} name={activeCall.peerName} size="2xl" />
          </div>
          <h2 className="font-display font-bold text-2xl">{activeCall.peerName}</h2>
          <p className="text-sm text-zinc-300">{statusLabel}</p>
        </div>
      )}

      {/* Local PiP video preview */}
      {activeCall.mode === 'video' && localStream && !activeCall.isCameraOff && (
        <div className="absolute bottom-28 right-5 z-20 w-28 sm:w-36 aspect-[3/4] rounded-2xl overflow-hidden border border-white/20 shadow-2xl bg-black">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover scale-x-[-1]"
          />
        </div>
      )}

      {/* Bottom controls */}
      <div className="relative z-10 px-6 pb-10 pt-4 flex items-center justify-center flex-wrap gap-3 sm:gap-4">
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
              className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors ${
                activeCall.isMuted ? 'bg-white text-zinc-950' : 'bg-white/15 hover:bg-white/25'
              }`}
            >
              {activeCall.isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              onClick={toggleCallSpeaker}
              aria-label="Toggle speaker"
              className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors ${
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
                className="px-4 h-13 rounded-full bg-purple-600/80 hover:bg-purple-600 flex items-center gap-2 text-xs font-semibold transition-colors"
              >
                <Video className="w-4 h-4" />
                <span>Video</span>
              </button>
            ) : (
              <>
                <button
                  onClick={toggleCallCamera}
                  aria-label="Toggle camera"
                  className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors ${
                    activeCall.isCameraOff ? 'bg-white text-zinc-950' : 'bg-white/15 hover:bg-white/25'
                  }`}
                >
                  {activeCall.isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>
                <button
                  onClick={switchCallCamera}
                  aria-label="Switch front/back camera"
                  className="w-13 h-13 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
                <button
                  onClick={toggleScreenShare}
                  aria-label="Share screen"
                  className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors ${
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
              className="w-15 h-15 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center shadow-lg transition-transform active:scale-95"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
