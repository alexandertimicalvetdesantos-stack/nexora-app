import { useState } from 'react';
import { Moon, Sun, ArrowRight, ShieldCheck, Users, Video, Music2 } from 'lucide-react';
import { useNexora } from '../context/NexoraContext';
import { APP_ICON_URL, FOUNDER_INFO, SPLASH_BG_URL } from '../types';

export function AuthSplash() {
  const { signInWithGoogle, darkMode, toggleDarkMode } = useNexora();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white dark:bg-[#0B0D14] text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* Compact 3-zone header */}
      <header className="w-full max-w-7xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <span className="font-display font-extrabold text-xl tracking-tight nexora-gradient-text whitespace-nowrap shrink-0">
          NEXORA
        </span>
        <div className="hidden md:flex items-center gap-6 text-sm text-zinc-500 dark:text-zinc-400">
          <span>Mutual Friends</span>
          <span aria-hidden="true">·</span>
          <span>Live Messaging</span>
          <span aria-hidden="true">·</span>
          <span>Audio & Video Calls</span>
          <span aria-hidden="true">·</span>
          <span>Share Notes</span>
        </div>
        <button
          onClick={toggleDarkMode}
          aria-label="Toggle theme"
          className="min-h-[40px] min-w-[40px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      {/* Main 2-column full-viewport presence */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        {/* Left: Editorial splash card with generated visual */}
        <div className="lg:col-span-7 relative rounded-3xl overflow-hidden bg-[#0F111A] min-h-[360px] lg:min-h-[560px] flex flex-col justify-between p-8 sm:p-12">
          <img
            src={SPLASH_BG_URL}
            alt="NEXORA sculpted glass artwork"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D14] via-[#0B0D14]/45 to-transparent" />

          <div className="relative z-10 flex items-center gap-3">
            <img
              src={APP_ICON_URL}
              alt="NEXORA App Icon"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-2xl object-cover shadow-lg ring-1 ring-white/15"
            />
            <span className="text-white/90 text-sm font-medium tracking-wide">
              Global Friend Network
            </span>
          </div>

          <div className="relative z-10 max-w-xl">
            <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-6xl tracking-tight text-white leading-[1.06] [text-wrap:balance]">
              Connect. Create. Share. Discover.
            </h1>
            <p className="mt-4 text-base sm:text-lg text-zinc-300 leading-relaxed">
              A next-generation social network built around real mutual friendships, Share Notes with music previews, vertical Reels, live messaging, and direct WebRTC audio and video calls.
            </p>
            <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-white/10 text-xs text-zinc-300">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-pink-400 shrink-0" />
                <span>Real Friends</span>
              </div>
              <div className="flex items-center gap-2">
                <Video className="w-4 h-4 text-orange-400 shrink-0" />
                <span>WebRTC Calls</span>
              </div>
              <div className="flex items-center gap-2">
                <Music2 className="w-4 h-4 text-purple-400 shrink-0" />
                <span>Music Notes</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-pink-300 shrink-0" />
                <span>Zero Fake Data</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Clean Authentication Panel */}
        <div className="lg:col-span-5 flex flex-col justify-center">
          <div className="rounded-3xl bg-zinc-50 dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-8 sm:p-10">
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-zinc-950 dark:text-white">
              Welcome to NEXORA
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Sign in with your verified Google account to create your profile, add real friends, message in real time, and place audio or video calls.
            </p>

            {error && (
              <div className="mt-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-600 dark:text-red-400">
                {error}
              </div>
            )}

            <button
              onClick={handleLogin}
              disabled={busy}
              className="mt-7 w-full min-h-[52px] px-5 py-3.5 rounded-2xl nexora-gradient text-white font-display font-semibold text-sm flex items-center justify-center gap-3 shadow-lg shadow-purple-600/20 hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60"
            >
              <svg className="w-5 h-5 bg-white rounded-full p-0.5 shrink-0" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
              </svg>
              <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="mt-8 pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5 text-xs text-zinc-500 dark:text-zinc-400">
              <div className="flex items-center justify-between">
                <span>Online Indicator</span>
                <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-pink-500" /> Pink = Online
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Offline Indicator</span>
                <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" /> Yellow = Offline
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Relationship Model</span>
                <span className="text-zinc-700 dark:text-zinc-300">Mutual Friends Only</span>
              </div>
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-zinc-500 dark:text-zinc-500">
            Founded by {FOUNDER_INFO.name} ({FOUNDER_INFO.born}) · © {new Date().getFullYear()} NEXORA
          </p>
        </div>
      </main>
    </div>
  );
}
