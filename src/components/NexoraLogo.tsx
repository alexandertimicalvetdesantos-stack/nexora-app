import { useState } from 'react';
import { APP_ICON_URL } from '../types';

export function NexoraLogo({
  size = 'md',
  showWordmark = true,
}: {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}) {
  const [imgErr, setImgErr] = useState(false);
  const iconCls = size === 'sm' ? 'w-7 h-7 rounded-lg' : size === 'lg' ? 'w-12 h-12 rounded-2xl' : 'w-9 h-9 rounded-xl';
  const textCls = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-3xl' : 'text-xl';

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <span className={`${iconCls} overflow-hidden shrink-0 flex items-center justify-center bg-[#0F111A] shadow-sm`}>
        {!imgErr ? (
          <img
            src={APP_ICON_URL}
            alt="NEXORA emblem"
            referrerPolicy="no-referrer"
            onError={() => setImgErr(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <svg viewBox="0 0 36 36" className="w-full h-full p-1.5" fill="none">
            <defs>
              <linearGradient id="nxGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#7C3AED" />
                <stop offset="55%" stopColor="#EC4899" />
                <stop offset="100%" stopColor="#F97316" />
              </linearGradient>
            </defs>
            <path
              d="M7 28V8l11 14L29 8v20"
              stroke="url(#nxGrad)"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
      {showWordmark && (
        <span className={`font-display font-extrabold tracking-tight ${textCls} nexora-gradient-text`}>
          NEXORA
        </span>
      )}
    </span>
  );
}
