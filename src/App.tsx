import { lazy, Suspense, useEffect, useState, useCallback } from 'react';
import {
  Home,
  Film,
  MessageCircle,
  Users,
  User as UserIcon,
  Search,
  Bell,
  Sparkles,
  Music2,
  Compass,
  Calendar,
  BarChart3,
  Gamepad2,
  Settings,
  Shield,
  Menu,
  X,
  Moon,
  Sun,
  Pause,
  Play,
  Plus,
  Loader2,
  Orbit,
  ArrowUpRight,
  MailCheck,
  RefreshCw,
  Globe,
  AlertTriangle,
} from 'lucide-react';
import { NexoraProvider, useNexora } from './context/NexoraContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NexoraLogo } from './components/NexoraLogo';
import { AuthSplash } from './components/AuthSplash';
import { TwoFactorGate } from './components/TwoFactorGate';
import { Avatar } from './components/Avatar';
import { HomeFeedView } from './components/HomeFeedView';
import { PWAInstallButton, OfflineIndicator } from './components/PWAInstallPrompt';
import { RichNotificationBanner, type RichBannerItem } from './components/RichNotificationBanner';
import { UNIVERSE_FEATURE_MAP } from './data/universeCatalog';
import { directConversationId, formatAuthError, formatLastSeen } from './lib/firebase';
import { buildNotificationActionUrl } from './lib/notifications';
import type { MainTab, PostDoc, SecondaryView } from './types';

import type { ExploreFilterTab } from './components/NexoraExploreView';

// Code-split heavy views so initial startup on Android / mobile is fast
const CallOverlay = lazy(() => import('./components/CallOverlay').then((m) => ({ default: m.CallOverlay })));
const ReelsView = lazy(() => import('./components/ReelsView').then((m) => ({ default: m.ReelsView })));
const MessagesView = lazy(() => import('./components/MessagesView').then((m) => ({ default: m.MessagesView })));
const NexoraExploreView = lazy(() =>
  import('./components/NexoraExploreView').then((m) => ({ default: m.NexoraExploreView }))
);
const ProfileView = lazy(() => import('./components/ProfileView').then((m) => ({ default: m.ProfileView })));
const AskChatGptView = lazy(() => import('./components/AskChatGptView').then((m) => ({ default: m.AskChatGptView })));
const MusicLibrary = lazy(() => import('./components/MusicLibraryModal').then((m) => ({ default: m.MusicLibrary })));
const NexoraUniverseView = lazy(() =>
  import('./components/universe/NexoraUniverseView').then((m) => ({ default: m.NexoraUniverseView }))
);
const GlobalExploreView = lazy(() => import('./components/global/GlobalExploreView'));
const NotificationsView = lazy(() =>
  import('./components/SecondaryHubViews').then((m) => ({ default: m.NotificationsView }))
);
const CommunitiesView = lazy(() =>
  import('./components/SecondaryHubViews').then((m) => ({ default: m.CommunitiesView }))
);
const EventsView = lazy(() => import('./components/SecondaryHubViews').then((m) => ({ default: m.EventsView })));
const CreatorStudioView = lazy(() =>
  import('./components/SecondaryHubViews').then((m) => ({ default: m.CreatorStudioView }))
);
const EntertainmentView = lazy(() =>
  import('./components/SecondaryHubViews').then((m) => ({ default: m.EntertainmentView }))
);
const SettingsView = lazy(() => import('./components/SecondaryHubViews').then((m) => ({ default: m.SettingsView })));
const NotificationSettingsView = lazy(() =>
  import('./components/NotificationSettingsView').then((m) => ({ default: m.NotificationSettingsView }))
);
const AdminDashboardView = lazy(() =>
  import('./components/SecondaryHubViews').then((m) => ({ default: m.AdminDashboardView }))
);

function ViewFallback() {
  return (
    <div className="max-w-3xl mx-auto py-16 flex items-center justify-center">
      <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
    </div>
  );
}

function parseUniverseHash(): { inUniverse: boolean; featureId: string | null } {
  const hash = window.location.hash || '';
  if (hash === '#/universe' || hash === '#/universe/') {
    return { inUniverse: true, featureId: null };
  }
  const match = hash.match(/^#\/universe\/([a-z0-9-]+)\/?$/i);
  if (match && UNIVERSE_FEATURE_MAP[match[1]]) {
    return { inUniverse: true, featureId: match[1] };
  }
  return { inUniverse: false, featureId: null };
}

function NexoraShell() {
  const {
    user,
    emailVerified,
    resendVerificationEmail,
    refreshAuthUser,
    firestorePermissionError,
    retryFirestore,
    showToast,
    authReady,
    isAdmin,
    myProfile,
    myPrivate,
    twoFactorConfig,
    twoFactorVerifiedThisSession,
    setTwoFactorVerifiedThisSession,
    logout,
    profilesMap,
    friendRequests,
    unreadNotifications,
    unreadMessagesCount,
    activeNotifBanner,
    dismissNotifBanner,
    markNotificationRead,
    acceptFriendRequest,
    rejectFriendRequest,
    onlineUids,
    lastSeenMap,
    getFriendUids,
    openDirectConversation,
    darkMode,
    toggleDarkMode,
    playingTrack,
    isTrackPlaying,
    playTrackPreview,
    stopTrackPreview,
    toast,
  } = useNexora();

  const initialRoute = parseUniverseHash();
  const initialGroupFromUrl = (() => {
    try {
      return new URLSearchParams(window.location.search).get('group');
    } catch {
      return null;
    }
  })();
  const [mainTab, setMainTab] = useState<MainTab>('home');
  const [exploreSection, setExploreSection] = useState<ExploreFilterTab | undefined>(undefined);
  const [secondary, setSecondary] = useState<SecondaryView>(
    initialRoute.inUniverse ? 'universe' : initialGroupFromUrl ? 'communities' : null
  );
  const [universeFeatureId, setUniverseFeatureId] = useState<string | null>(initialRoute.featureId);
  const [deepLinkGroupId, setDeepLinkGroupId] = useState<string | null>(initialGroupFromUrl);
  const [viewingUid, setViewingUid] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [pendingSharePost, setPendingSharePost] = useState<PostDoc | null>(null);
  const [triggerPostComposer, setTriggerPostComposer] = useState(false);
  const [verifyBannerDismissed, setVerifyBannerDismissed] = useState(false);
  const [permBannerDismissed, setPermBannerDismissed] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState<'resend' | 'refresh' | null>(null);

  // Listen for Google Maps Platform Demo Key quota exhaustion events
  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Sync browser & Android hardware/gesture Back navigation with Universe routes
  useEffect(() => {
    const syncFromHash = () => {
      const parsed = parseUniverseHash();
      if (parsed.inUniverse) {
        setSecondary('universe');
        setUniverseFeatureId(parsed.featureId);
      } else {
        setUniverseFeatureId(null);
        setSecondary((prev) => (prev === 'universe' ? null : prev));
      }
    };
    window.addEventListener('popstate', syncFromHash);
    window.addEventListener('hashchange', syncFromHash);
    return () => {
      window.removeEventListener('popstate', syncFromHash);
      window.removeEventListener('hashchange', syncFromHash);
    };
  }, []);

  const openUniverse = useCallback((featureId: string | null = null) => {
    const targetHash = featureId ? `#/universe/${featureId}` : '#/universe';
    if (window.location.hash !== targetHash) {
      window.history.pushState({ universe: true, featureId }, '', targetHash);
    }
    setSecondary('universe');
    setUniverseFeatureId(featureId);
    setDrawerOpen(false);
  }, []);

  const selectUniverseFeature = useCallback((featureId: string | null) => {
    if (featureId) {
      const targetHash = `#/universe/${featureId}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ universe: true, featureId }, '', targetHash);
      }
      setUniverseFeatureId(featureId);
    } else {
      if (window.location.hash.startsWith('#/universe/')) {
        window.history.pushState({ universe: true, featureId: null }, '', '#/universe');
      }
      setUniverseFeatureId(null);
    }
  }, []);

  const exitUniverse = useCallback(() => {
    if (window.location.hash.startsWith('#/universe')) {
      window.history.pushState({}, '', `${window.location.pathname}${window.location.search}`);
    }
    setUniverseFeatureId(null);
    setSecondary(null);
  }, []);

  const myUid = user?.uid || '';

  const clearUniverseHash = useCallback(() => {
    if (window.location.hash.startsWith('#/universe')) {
      window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
    }
    setUniverseFeatureId(null);
  }, []);

  const handleStartChat = useCallback(
    (targetUid: string) => {
      if (!myUid) return;
      const optimisticCid = directConversationId(myUid, targetUid);
      clearUniverseHash();
      setSecondary(null);
      setViewingUid(null);
      setDrawerOpen(false);
      setActiveConvId(optimisticCid);
      setMainTab('message');
      openDirectConversation(targetUid)
        .then((cid) => {
          if (cid && cid !== optimisticCid) {
            setActiveConvId(cid);
          }
        })
        .catch((err) => {
          setActiveConvId((prev) => (prev === optimisticCid ? null : prev));
          showToast(err instanceof Error ? err.message : 'Unable to start conversation.', 'error');
        });
    },
    [clearUniverseHash, myUid, openDirectConversation, showToast]
  );

  const navigateByActionUrl = useCallback(
    (actionUrl: string) => {
      try {
        const parsed = new URL(actionUrl, window.location.origin);
        const view = parsed.searchParams.get('view');
        const convId = parsed.searchParams.get('convId');
        const targetUid = parsed.searchParams.get('uid');
        const groupId = parsed.searchParams.get('group');

        clearUniverseHash();
        setDrawerOpen(false);

        if (groupId) {
          setDeepLinkGroupId(groupId);
          setSecondary('communities');
          return;
        }
        if (view === 'message') {
          if (convId) setActiveConvId(convId);
          setSecondary(null);
          setViewingUid(null);
          setMainTab('message');
          return;
        }
        if (view === 'profile' && targetUid) {
          if (targetUid === myUid) {
            setSecondary(null);
            setViewingUid(null);
            setMainTab('profile');
          } else {
            setViewingUid(targetUid);
            setSecondary('view_profile');
          }
          return;
        }
        if (view === 'notification_settings') {
          setSecondary('notification_settings');
          return;
        }
        if (view === 'notifications') {
          setSecondary('notifications');
          return;
        }
        if (view === 'home') {
          setSecondary(null);
          setViewingUid(null);
          setMainTab('home');
        }
      } catch {
        setSecondary('notifications');
      }
    },
    [clearUniverseHash, myUid]
  );

  useEffect(() => {
    if (!authReady || !myUid) return;
    if (window.location.search.includes('view=')) {
      navigateByActionUrl(window.location.href);
      const params = new URLSearchParams(window.location.search);
      params.delete('view');
      params.delete('convId');
      params.delete('uid');
      params.delete('postId');
      params.delete('storyUid');
      const qs = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
    }

    const onCustomNavigate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ url?: string }>).detail;
      if (detail?.url) navigateByActionUrl(detail.url);
    };
    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'NEXORA_NAVIGATE' && typeof ev.data.url === 'string') {
        navigateByActionUrl(ev.data.url);
      }
    };

    window.addEventListener('nexora:navigate', onCustomNavigate);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    return () => {
      window.removeEventListener('nexora:navigate', onCustomNavigate);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [authReady, myUid, navigateByActionUrl]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white dark:bg-[#0B0D14] gap-4">
        <NexoraLogo size="lg" />
        <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
      </div>
    );
  }

  if (!user) {
    return <AuthSplash />;
  }

  if (myPrivate?.twoFactorEnabled && twoFactorConfig?.enabled && !twoFactorVerifiedThisSession) {
    return (
      <TwoFactorGate
        uid={user.uid}
        email={user.email || undefined}
        config={twoFactorConfig}
        onVerified={() => setTwoFactorVerifiedThisSession(true)}
        onLogout={logout}
      />
    );
  }

  const pendingReqCount = friendRequests.filter((r) => r.toUid === myUid && r.status === 'pending').length;
  const myFriends = getFriendUids(myUid)
    .map((id) => profilesMap[id])
    .filter(Boolean);

  const navigateMain = (tab: MainTab) => {
    clearUniverseHash();
    setSecondary(null);
    setViewingUid(null);
    if (tab !== 'explore') {
      setExploreSection(undefined);
    }
    setMainTab(tab);
    setDrawerOpen(false);
  };

  const openExploreSection = (section: ExploreFilterTab = 'all') => {
    clearUniverseHash();
    setSecondary(null);
    setViewingUid(null);
    setExploreSection(section);
    setMainTab('explore');
    setDrawerOpen(false);
  };

  const navigateSecondary = (view: SecondaryView) => {
    if (view === 'universe') {
      openUniverse(null);
      return;
    }
    if (view === 'explore') {
      openExploreSection('all');
      return;
    }
    clearUniverseHash();
    setSecondary(view);
    setDrawerOpen(false);
  };

  const handleOpenProfile = (uid: string) => {
    clearUniverseHash();
    if (uid === myUid) {
      navigateMain('profile');
    } else {
      setViewingUid(uid);
      setSecondary('view_profile');
      setDrawerOpen(false);
    }
  };

  const handleOpenConversation = (cid: string) => {
    setActiveConvId(cid);
    navigateMain('message');
  };

  const handleSharePostToMessage = (post: PostDoc) => {
    setPendingSharePost(post);
    navigateMain('message');
  };

  const primaryTabs: Array<{ id: MainTab; label: string; icon: typeof Home; badge?: number }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'reels', label: 'Reels', icon: Film },
    { id: 'message', label: 'Message', icon: MessageCircle, badge: unreadMessagesCount },
    { id: 'explore', label: 'NEXORA Explore', icon: Compass, badge: pendingReqCount },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const mobileBottomTabs = primaryTabs;

  const showEmailVerifyBanner = Boolean(user.email && !emailVerified && !verifyBannerDismissed);

  const handleResendVerification = async () => {
    setVerifyBusy('resend');
    try {
      await resendVerificationEmail();
    } catch (err) {
      showToast(formatAuthError(err), 'error');
    } finally {
      setVerifyBusy(null);
    }
  };

  const handleRefreshVerification = async () => {
    setVerifyBusy('refresh');
    try {
      const ok = await refreshAuthUser();
      if (ok) {
        showToast('Email verified! Account security & admin checks updated.', 'success');
      } else {
        showToast(
          `Email verification is still pending for ${user.email || 'your account'}. Open the link in your inbox (check Spam), then tap Refresh Status.`,
          'info'
        );
      }
    } catch (err) {
      showToast(formatAuthError(err), 'error');
    } finally {
      setVerifyBusy(null);
    }
  };

  const menuItems: Array<{ id: SecondaryView; label: string; icon: typeof Compass; badge?: number }> = [
    { id: 'global_explore', label: 'Global Explore', icon: Globe },
    { id: 'universe', label: 'NEXORA Universe', icon: Orbit },
    { id: 'chatgpt', label: 'Ask ChatGPT', icon: Sparkles },
    { id: 'music', label: 'Music Library', icon: Music2 },
    { id: 'communities', label: 'Groups & Communities', icon: Compass },
    { id: 'events', label: 'Live & Events', icon: Calendar },
    { id: 'creator_studio', label: 'Creator Studio', icon: BarChart3 },
    { id: 'entertainment', label: 'Entertainment', icon: Gamepad2 },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
    { id: 'settings', label: 'Settings', icon: Settings },
    ...(isAdmin ? [{ id: 'admin' as SecondaryView, label: 'Admin Dashboard', icon: Shield }] : []),
  ];

  const showRightRail = !secondary && mainTab === 'home';

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-zinc-50 dark:bg-[#0B0D14] text-zinc-950 dark:text-zinc-100 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 sticky top-0 h-screen bg-white dark:bg-[#0F121D] border-r border-zinc-200 dark:border-zinc-800/90 px-4 py-5 justify-between overflow-y-auto no-scrollbar">
        <div className="space-y-6">
          <div className="px-2 flex items-center justify-between">
            <button onClick={() => navigateMain('home')} className="text-left">
              <NexoraLogo size="md" />
            </button>
            <button
              onClick={toggleDarkMode}
              aria-label="Toggle Light/Dark mode"
              className="w-8 h-8 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <button
            onClick={() => {
              navigateMain('home');
              setTriggerPostComposer(true);
            }}
            className="w-full py-2.5 px-4 rounded-xl nexora-gradient text-white text-xs font-display font-semibold flex items-center justify-center gap-2 shadow-md shadow-purple-600/15 hover:opacity-95 transition-opacity"
          >
            <Plus className="w-4 h-4" /> Create Post
          </button>

          <nav className="space-y-1">
            {primaryTabs.map((t) => {
              const Icon = t.icon;
              const active = !secondary && mainTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => navigateMain(t.id)}
                  className={`w-full px-3 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-between transition-colors ${
                    active
                      ? 'bg-gradient-to-r from-purple-600/12 to-pink-500/12 text-purple-700 dark:text-pink-300 border border-purple-500/20'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-purple-600 dark:text-pink-400' : ''}`} />
                    <span className="truncate">{t.label}</span>
                  </span>
                  {t.badge ? (
                    <span className="font-mono text-[11px] tabular-nums text-pink-500 font-bold">{t.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-0.5">
            {menuItems.map((m) => {
              const Icon = m.icon;
              const active = secondary === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => navigateSecondary(m.id)}
                  className={`w-full px-3 py-2 rounded-xl text-[13px] font-medium flex items-center justify-between transition-colors ${
                    active
                      ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </span>
                  {m.badge ? (
                    <span className="font-mono text-[11px] tabular-nums text-pink-500 font-bold">{m.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <PWAInstallButton variant="sidebar" />
        </div>

        {/* Bottom signed-in user row */}
        <button
          onClick={() => navigateMain('profile')}
          className="mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-2.5 text-left px-1 hover:opacity-90"
        >
          <Avatar
            src={myProfile?.photoURL}
            name={myProfile?.displayName || user.displayName || 'You'}
            size="sm"
            showStatus
            isOnline={onlineUids.has(myUid)}
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold truncate">{myProfile?.displayName || user.displayName}</p>
            <p className="text-[11px] text-zinc-500 truncate">@{myProfile?.username || 'member'}</p>
          </div>
        </button>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Mobile Top Header */}
        <header className="lg:hidden sticky top-0 z-30 h-[52px] px-4 bg-white/90 dark:bg-[#0F121D]/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <button onClick={() => navigateMain('home')} aria-label="NEXORA Home">
            <NexoraLogo size="sm" />
          </button>
          <div className="flex items-center gap-1">
            <PWAInstallButton variant="compact" />
            <button
              onClick={() => navigateSecondary('global_explore')}
              aria-label="Global Explore"
              className={`min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center ${
                secondary === 'global_explore'
                  ? 'text-purple-600 dark:text-purple-400'
                  : 'text-zinc-600 dark:text-zinc-300'
              }`}
              title="Global Explore"
            >
              <Globe className="w-5 h-5" />
            </button>
            <button
              onClick={() => openExploreSection('all')}
              aria-label="NEXORA Explore"
              className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              onClick={() => navigateSecondary('notifications')}
              aria-label="Notifications"
              className="relative min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-pink-500" />
              )}
            </button>
            <button
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Google Maps Platform Demo Key Quota Banner */}
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-300 dark:border-amber-800 px-4 sm:px-6 py-2.5 sticky top-[52px] lg:top-0 z-30">
            <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-100">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Google Maps demo-key quota limit reached.{' '}
                  <a
                    href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold underline hover:opacity-80"
                  >
                    Learn how to add your own billing-enabled API key ↗
                  </a>
                </span>
              </div>
              <button
                onClick={() => setGmpQuotaExceeded(false)}
                aria-label="Dismiss Google Maps quota notice"
                className="p-1 text-amber-800 dark:text-amber-200 hover:opacity-75"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Non-blocking Email Verification Banner */}
        {showEmailVerifyBanner && (
          <div className="bg-amber-50 dark:bg-amber-950/35 border-b border-amber-200 dark:border-amber-800/60 px-4 sm:px-6 py-2.5">
            <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 min-w-0">
                <MailCheck className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span className="break-words">
                  Email verification is still pending for <strong>{user.email}</strong>. Public features stay available — verify for account security &amp; recovery.
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={handleResendVerification}
                  disabled={verifyBusy !== null}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-60"
                >
                  {verifyBusy === 'resend' ? 'Sending…' : 'Resend Verification Email'}
                </button>
                <button
                  onClick={handleRefreshVerification}
                  disabled={verifyBusy !== null}
                  className="px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-semibold inline-flex items-center gap-1 hover:bg-amber-100 dark:hover:bg-amber-900/40 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3 h-3 ${verifyBusy === 'refresh' ? 'animate-spin' : ''}`} />
                  Refresh Status
                </button>
                <button
                  onClick={() => setVerifyBannerDismissed(true)}
                  aria-label="Dismiss verification notice"
                  className="p-1 text-amber-700 dark:text-amber-300 hover:opacity-75"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Non-blocking Firestore Permission Denied Banner */}
        {firestorePermissionError && !permBannerDismissed && (
          <div className="bg-red-50 dark:bg-red-950/35 border-b border-red-200 dark:border-red-800/60 px-4 sm:px-6 py-2.5">
            <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-red-900 dark:text-red-200 min-w-0">
                <Shield className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                <span className="break-words">{firestorePermissionError}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={async () => {
                    showToast('Checking Cloud Firestore connection…', 'info');
                    const synced = await retryFirestore();
                    if (synced) {
                      showToast('Cloud Firestore synced!', 'success');
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Retry
                </button>
                <button
                  onClick={() => setPermBannerDismissed(true)}
                  aria-label="Dismiss database notice"
                  className="p-1 text-red-700 dark:text-red-300 hover:opacity-75"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Scrollable Workspace */}
        <main className="flex-1 px-3 sm:px-6 lg:px-8 py-4 sm:py-5 pb-24 lg:pb-8 flex gap-8 justify-center min-w-0">
          <div className="flex-1 min-w-0">
            <Suspense fallback={<ViewFallback />}>
            {secondary === 'global_explore' ? (
              <GlobalExploreView
                currentUid={myUid}
                friendUids={getFriendUids(myUid)}
                profilesMap={profilesMap}
              />
            ) : secondary === 'explore' ? (
              <NexoraExploreView
                initialSection={exploreSection}
                onSectionHandled={() => setExploreSection(undefined)}
                onOpenProfile={handleOpenProfile}
                onStartChat={handleStartChat}
                onSharePostToMessage={handleSharePostToMessage}
                onOpenReels={() => navigateMain('reels')}
                onOpenCommunity={(gid) => {
                  if (gid) setDeepLinkGroupId(gid);
                  navigateSecondary('communities');
                }}
                onOpenUniverse={() => openUniverse(null)}
                onOpenMusic={() => navigateSecondary('music')}
              />
            ) : secondary === 'notifications' ? (
              <NotificationsView
                onOpenProfile={handleOpenProfile}
                onOpenSettings={() => navigateSecondary('notification_settings')}
                onOpenNotification={(n) => {
                  const url =
                    n.actionUrl ||
                    buildNotificationActionUrl({
                      kind: n.kind,
                      targetId: n.targetId,
                      actorUid: n.actorUid,
                      category: n.category,
                    });
                  navigateByActionUrl(url);
                }}
              />
            ) : secondary === 'notification_settings' ? (
              <NotificationSettingsView onBack={() => setSecondary('notifications')} />
            ) : secondary === 'chatgpt' ? (
              <AskChatGptView />
            ) : secondary === 'music' ? (
              <div className="max-w-3xl mx-auto rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 min-h-[75vh]">
                <MusicLibrary embedded />
              </div>
            ) : secondary === 'communities' ? (
              <CommunitiesView
                initialGroupId={deepLinkGroupId}
                onOpenProfile={handleOpenProfile}
                onClearInitialGroup={() => {
                  setDeepLinkGroupId(null);
                  if (window.location.search.includes('group=')) {
                    const params = new URLSearchParams(window.location.search);
                    params.delete('group');
                    const qs = params.toString();
                    window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
                  }
                }}
              />
            ) : secondary === 'events' ? (
              <EventsView />
            ) : secondary === 'creator_studio' ? (
              <CreatorStudioView />
            ) : secondary === 'entertainment' ? (
              <EntertainmentView
                onOpenMusic={() => navigateSecondary('music')}
                onOpenChatGpt={() => navigateSecondary('chatgpt')}
              />
            ) : secondary === 'settings' ? (
              <SettingsView onOpenNotificationSettings={() => navigateSecondary('notification_settings')} />
            ) : secondary === 'admin' ? (
              <AdminDashboardView />
            ) : secondary === 'view_profile' && viewingUid ? (
              <ProfileView
                targetUid={viewingUid}
                onBack={() => setSecondary(null)}
                onOpenProfile={handleOpenProfile}
                onStartChat={handleStartChat}
                onSharePostToMessage={handleSharePostToMessage}
              />
            ) : mainTab === 'home' ? (
              <HomeFeedView
                onOpenProfile={handleOpenProfile}
                onSharePostToMessage={handleSharePostToMessage}
                onOpenGroups={() => navigateSecondary('communities')}
                onOpenReels={() => navigateMain('reels')}
                externalOpenComposer={triggerPostComposer}
                onComposerHandled={() => setTriggerPostComposer(false)}
              />
            ) : mainTab === 'reels' ? (
              <ReelsView onOpenProfile={handleOpenProfile} />
            ) : mainTab === 'message' ? (
              <MessagesView
                initialConversationId={activeConvId}
                pendingSharePost={pendingSharePost}
                onClearPendingShare={() => setPendingSharePost(null)}
                onOpenProfile={handleOpenProfile}
              />
            ) : mainTab === 'explore' ? (
              <NexoraExploreView
                initialSection={exploreSection}
                onSectionHandled={() => setExploreSection(undefined)}
                onOpenProfile={handleOpenProfile}
                onStartChat={handleStartChat}
                onSharePostToMessage={handleSharePostToMessage}
                onOpenReels={() => navigateMain('reels')}
                onOpenCommunity={(gid) => {
                  if (gid) setDeepLinkGroupId(gid);
                  navigateSecondary('communities');
                }}
                onOpenUniverse={() => openUniverse(null)}
                onOpenMusic={() => navigateSecondary('music')}
              />
            ) : (
              <ProfileView
                onOpenProfile={handleOpenProfile}
                onStartChat={handleStartChat}
                onSharePostToMessage={handleSharePostToMessage}
              />
            )}
            </Suspense>
          </div>

          {/* Desktop Right Rail (on Home only) */}
          {showRightRail && (
            <aside className="hidden xl:block w-72 shrink-0 space-y-5">
              {/* Real Friends Presence List */}
              <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-white">
                    Friends ({myFriends.length})
                  </h3>
                  <button
                    onClick={() => openExploreSection('friends')}
                    className="text-[11px] font-semibold text-purple-600 dark:text-pink-400 hover:underline"
                  >
                    See all
                  </button>
                </div>
                {myFriends.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-4 text-center">
                    No friends added yet. Open Friends to connect with real members.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto">
                    {myFriends.slice(0, 12).map((fp) => {
                      const online = onlineUids.has(fp.uid);
                      return (
                        <button
                          key={fp.uid}
                          onClick={() => handleStartChat(fp.uid)}
                          className="w-full flex items-center gap-2.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900 p-1.5 rounded-xl transition-colors"
                        >
                          <Avatar src={fp.photoURL} name={fp.displayName} size="sm" showStatus isOnline={online} />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold truncate">{fp.displayName}</p>
                            <p className={`text-[10px] truncate ${online ? 'text-pink-500' : 'text-zinc-400'}`}>
                              {online ? 'Active now' : formatLastSeen(lastSeenMap[fp.uid])}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Quick Global Explore hub card */}
              <button
                onClick={() => navigateSecondary('global_explore')}
                className="group w-full text-left rounded-3xl bg-gradient-to-br from-purple-700 via-pink-600 to-orange-500 text-white p-4 shadow-md shadow-orange-500/15 hover:opacity-95 transition-opacity"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="flex items-center gap-2">
                    <Globe className="w-4 h-4" />
                    <span className="text-xs font-display font-bold">GLOBAL EXPLORE</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
                <p className="text-xs text-white/90 leading-relaxed">
                  Live planetary tools — Weather, 3D Earth, World Clock, AQI, Sun, News &amp; Earth Alerts.
                </p>
              </button>

              {/* Quick Groups & Communities card */}
              <button
                onClick={() => navigateSecondary('communities')}
                className="group w-full text-left rounded-3xl bg-gradient-to-br from-purple-700 via-pink-600 to-orange-500 text-white p-4 shadow-md shadow-purple-600/15 hover:opacity-95 transition-opacity"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="flex items-center gap-2">
                    <Compass className="w-4 h-4" />
                    <span className="text-xs font-display font-bold">NEXORA MODERN GROUPS</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
                <p className="text-xs text-white/90 leading-relaxed">
                  Create groups, manage members &amp; admins, review join requests, and share invite links.
                </p>
              </button>

              {/* Quick Ask ChatGPT card */}
              <button
                onClick={() => navigateSecondary('chatgpt')}
                className="w-full text-left rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 hover:border-purple-500/50 transition-colors"
              >
                <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 mb-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span className="text-xs font-display font-bold">Ask ChatGPT</span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Ask &ldquo;Who is the founder of NEXORA?&rdquo;, get fast answers in Nepali &amp; 50+ languages, or study with OpenAI ChatGPT.
                </p>
              </button>

              <p className="text-[11px] text-zinc-400 px-2">
                NEXORA · Connect. Create. Share. Discover. · © {new Date().getFullYear()}
              </p>
            </aside>
          )}
        </main>
      </div>

      {/* Global Mini Music Preview Player */}
      {playingTrack && (
        <div className="fixed top-14 lg:top-auto lg:bottom-4 right-3 sm:right-4 z-30 flex items-center gap-2.5 sm:gap-3 px-3 py-2 rounded-2xl bg-zinc-950/95 backdrop-blur-sm text-white shadow-2xl border border-white/10 max-w-[260px] sm:max-w-xs">
          {playingTrack.artworkUrl && (
            <img
              src={playingTrack.artworkUrl}
              alt={playingTrack.title}
              referrerPolicy="no-referrer"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-cover shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold truncate">{playingTrack.title}</p>
            <p className="text-[10px] text-zinc-400 truncate">{playingTrack.artist}</p>
          </div>
          <button
            type="button"
            onClick={() => playTrackPreview(playingTrack)}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 shrink-0 cursor-pointer"
            aria-label={isTrackPlaying ? 'Pause' : 'Play'}
          >
            {isTrackPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={stopTrackPreview}
            className="p-1 text-zinc-400 hover:text-white shrink-0 cursor-pointer"
            aria-label="Close music player"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar — Home | Reels | Message | NEXORA Explore | Profile */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0F121D]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-[58px] items-center">
          {mobileBottomTabs.map((t) => {
            const Icon = t.icon;
            const active = !secondary && mainTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => navigateMain(t.id)}
                className={`relative min-h-[44px] px-0.5 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-purple-600 dark:text-pink-400'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 w-7 h-0.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500"
                  />
                )}
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[9.5px] sm:text-[10px] font-semibold tracking-tight whitespace-nowrap truncate max-w-full">
                  {t.label}
                </span>
                {t.badge ? (
                  <span className="absolute top-1.5 right-3.5 w-2 h-2 rounded-full bg-pink-500" />
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile Slide-Over Menu Drawer for Secondary Modules */}
      {drawerOpen && (
        <div
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] h-full bg-white dark:bg-[#0F121D] border-l border-zinc-200 dark:border-zinc-800 p-5 flex flex-col overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <NexoraLogo size="sm" />
              <div className="flex items-center gap-1">
                <button
                  onClick={toggleDarkMode}
                  className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  aria-label="Toggle theme"
                >
                  {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-1">
              <button
                onClick={() => openExploreSection('friends')}
                className={`w-full min-h-[44px] px-3 rounded-xl text-sm font-medium flex items-center justify-between ${
                  !secondary && mainTab === 'explore' && exploreSection === 'friends'
                    ? 'bg-purple-600/10 text-purple-600 dark:text-pink-400'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Users className="w-4 h-4" />
                  <span>Friends Hub</span>
                </span>
                {pendingReqCount > 0 ? (
                  <span className="font-mono text-xs tabular-nums text-pink-500 font-bold">{pendingReqCount}</span>
                ) : null}
              </button>
              {menuItems.map((m) => {
                const Icon = m.icon;
                const active = secondary === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => navigateSecondary(m.id)}
                    className={`w-full min-h-[44px] px-3 rounded-xl text-sm font-medium flex items-center justify-between ${
                      active
                        ? 'bg-purple-600/10 text-purple-600 dark:text-purple-400'
                        : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      <span>{m.label}</span>
                    </span>
                    {m.badge ? (
                      <span className="font-mono text-xs tabular-nums text-pink-500 font-bold">{m.badge}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen NEXORA UNIVERSE Feature Hub */}
      {secondary === 'universe' && (
        <Suspense fallback={<ViewFallback />}>
          <NexoraUniverseView
            activeFeatureId={universeFeatureId}
            onSelectFeature={selectUniverseFeature}
            onExitUniverse={exitUniverse}
            onOpenProfile={handleOpenProfile}
            onStartChat={handleStartChat}
            onOpenConversation={handleOpenConversation}
            onSharePostToMessage={handleSharePostToMessage}
            onOpenSettings={() => navigateSecondary('settings')}
          />
        </Suspense>
      )}

      {/* Real WebRTC Audio / Video Call Overlay */}
      <Suspense fallback={null}>
        <CallOverlay />
      </Suspense>

      {/* Rich Foreground Alert Banner */}
      <RichNotificationBanner
        banner={activeNotifBanner}
        onDismiss={dismissNotifBanner}
        onMarkRead={markNotificationRead}
        onAcceptFriend={acceptFriendRequest}
        onDeclineFriend={rejectFriendRequest}
        onOpen={(banner: RichBannerItem) => {
          const url =
            banner.actionUrl ||
            buildNotificationActionUrl({
              kind: banner.kind,
              targetId: banner.targetId,
              actorUid: banner.actorUid,
              category: banner.category,
            });
          navigateByActionUrl(url);
          if (banner.notificationId) {
            void markNotificationRead(banner.notificationId);
          }
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed top-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl text-xs font-semibold shadow-xl border ${
            toast.tone === 'error'
              ? 'bg-red-600 text-white border-red-500'
              : toast.tone === 'success'
              ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 border-zinc-800'
              : 'bg-white dark:bg-[#191D2D] text-zinc-900 dark:text-white border-zinc-200 dark:border-zinc-700'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NexoraProvider>
        <NexoraShell />
        <OfflineIndicator />
      </NexoraProvider>
    </ErrorBoundary>
  );
}
