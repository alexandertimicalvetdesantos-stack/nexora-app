import { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'compact';
}

export function PWAInstallButton({ variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Auto-hide when already running in standalone installed mode
  if (isInstalled) return null;
  if (!isInstallable && !isIOS) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Install NEXORA app"
          title="Install NEXORA"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 text-white shadow-xs hover:opacity-95 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full mt-2 px-3 py-2.5 rounded-xl text-[13px] font-semibold flex items-center gap-2.5 bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{isIOS && !isInstallable ? 'Install on iOS' : 'Install NEXORA'}</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-zinc-900 dark:text-white">
                Install NEXORA on iOS
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="text-xs text-zinc-600 dark:text-zinc-300 space-y-2 list-decimal pl-4 leading-relaxed">
              <li>
                Tap the{' '}
                <span className="inline-flex items-center gap-1 font-semibold text-zinc-900 dark:text-white">
                  <Share className="w-3.5 h-3.5" /> Share
                </span>{' '}
                button in Safari&apos;s toolbar.
              </li>
              <li>
                Scroll down and tap{' '}
                <strong className="text-zinc-900 dark:text-white">Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong className="text-zinc-900 dark:text-white">Add</strong> to launch NEXORA like a native app.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed top-14 lg:top-auto lg:bottom-4 left-3 sm:left-4 z-30 pointer-events-none inline-flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline — using cached app shell</span>
    </div>
  );
}
