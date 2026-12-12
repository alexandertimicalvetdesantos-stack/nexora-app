import { memo, useEffect, useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { isSafeUrl, normalizeMediaUrl } from '../lib/firebase';
import type { Profile } from '../types';

interface AvatarProps {
  src?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  isOnline?: boolean;
  showStatus?: boolean;
  ring?: boolean;
  frame?: Profile['profileFrame'];
  className?: string;
  onClick?: () => void;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
  '2xl': 'w-28 h-28 text-3xl',
};

const DOT_MAP = {
  xs: 'w-2 h-2 border',
  sm: 'w-2.5 h-2.5 border-[1.5px]',
  md: 'w-3 h-3 border-2',
  lg: 'w-3.5 h-3.5 border-2',
  xl: 'w-4 h-4 border-2',
  '2xl': 'w-5 h-5 border-[3px]',
};

const FRAME_CLASS_MAP: Record<Exclude<NonNullable<Profile['profileFrame']>, 'none'>, string> = {
  aurora: 'p-[3px] frame-aurora',
  solar: 'p-[3px] frame-solar',
  prism: 'p-[3px] frame-prism',
  cosmos: 'p-[3px] frame-cosmos',
};

export const Avatar = memo(function Avatar({
  src,
  name = 'N',
  size = 'md',
  isOnline = false,
  showStatus = false,
  ring = false,
  frame = 'none',
  className = '',
  onClick,
}: AvatarProps) {
  const normalizedSrc = normalizeMediaUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [normalizedSrc]);

  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'N';

  const validSrc = !failed && isSafeUrl(normalizedSrc) ? normalizedSrc : undefined;
  const activeFrameClass = frame && frame !== 'none' ? FRAME_CLASS_MAP[frame] : ring ? 'p-[2px] nexora-ring' : '';
  const hasBorderMask = Boolean(activeFrameClass);

  return (
    <div
      onClick={onClick}
      className={`relative inline-flex shrink-0 rounded-full ${activeFrameClass} ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      <div
        className={`${SIZE_MAP[size]} rounded-full overflow-hidden flex items-center justify-center font-display font-bold select-none ${
          hasBorderMask ? 'border-2 border-white dark:border-[#0B0D14]' : ''
        } ${
          validSrc
            ? 'bg-zinc-200 dark:bg-zinc-800'
            : 'nexora-gradient text-white'
        }`}
      >
        {validSrc ? (
          <img
            src={validSrc}
            alt={name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>

      {/* Required: PINK DOT = ONLINE, YELLOW DOT = OFFLINE (strictly real server WebSocket presence) */}
      {showStatus && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          aria-label={isOnline ? 'Online' : 'Offline'}
          className={`absolute bottom-0 right-0 rounded-full border-white dark:border-[#0B0D14] ${DOT_MAP[size]} ${
            isOnline ? 'bg-pink-500' : 'bg-yellow-400'
          }`}
        />
      )}
    </div>
  );
});

export function VerifiedBadge({ className = 'w-4 h-4' }: { className?: string }) {
  return <BadgeCheck className={`${className} text-purple-600 dark:text-purple-400 shrink-0 inline`} aria-label="Verified" />;
}
